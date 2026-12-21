'use strict';

/**
 * Super Bot — proceso del bot (Baileys).
 * Uso:
 *   node src/bot.js [--session nombre] [--method qr|code] [--number 5491100000000]
 * Normalmente se lanza desde el panel: npm start
 */

const path = require('path');
const pino = require('pino');
const chalk = require('chalk');
const qrcodeTerminal = require('qrcode-terminal');

const { ROOT } = require('./core/util');
const { TMP_DIR, cleanTmp, ensureDir } = require('./core/store');
const { loadSettings, saveSettings } = require('./config');
const { getGroupSettings } = require('./core/groups');
const { default: makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, jidNormalizedUser } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const { handleMessage } = require('./handler');
const { registerAll, upsertGroup } = require('./core/groups');
const { markStarted } = require('./core/stats');
const { digits } = require('./core/util');
const { getMetadata } = require('./core/groupMeta');

// ── Argumentos ──────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const hasFlag = (name) => argv.includes(`--${name}`);

if (hasFlag('help')) {
  console.log(`Super Bot — opciones:\n  --session <nombre>   sesión en sessions/ (def: la del panel / principal)\n  --method qr|code     método de vinculación (def: qr)\n  --number <dígitos>   número para código de 8 dígitos\n  --help               esta ayuda`);
  process.exit(0);
}

ensureDir(TMP_DIR);
cleanTmp();

const settings = loadSettings();
const sessionName = (argOf('session', settings.session) || 'principal').replace(/[^\w-]/g, '');
const method = (argOf('method', settings.pairing?.method) || 'qr').toLowerCase();
const pairingNumber = String(argOf('number', settings.pairing?.number) || '').replace(/\D/g, '');
const SESSION_DIR = path.join(ROOT, 'sessions', sessionName);
ensureDir(SESSION_DIR);

const log = (msg) => console.log(`${chalk.gray(new Date().toISOString().slice(11, 19))} ${msg}`);

console.log(chalk.red.bold('\n🪚 Iniciando Super Bot…'));
console.log(chalk.gray(`  Sesión : sessions/${sessionName}`));
console.log(chalk.gray(`  Método : ${method === 'code' ? 'código de 8 dígitos' : 'código QR'}`));
console.log(chalk.gray(`  Node   : ${process.version}\n`));

let reconnectAttempts = 0;
const MAX_RECONNECT = 5;

async function connect() {
  // Versión de baileys: intenta la más reciente; si falla, usa una conocida
  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
  } catch {
    version = [2, 3000, 1015901307];
    log(chalk.yellow('[!] No se pudo obtener la última versión de WA Web; usando versión embebida.'));
  }

  const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
  const logger = pino({ level: 'silent' });

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    browser: ['Super Bot', 'Chrome', '1.0.0'],
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
    markOnlineOnConnect: false,
    getMessage: async () => ({ conversation: '' })
  });

  // ── Vinculación por código de 8 dígitos ──────────────────────────────
  let pairingRequested = false;
  async function requestPairingCodeIfNeeded() {
    if (pairingRequested) return;
    if (method !== 'code') return;
    if (state.creds.registered) return;
    pairingRequested = true;
    if (!pairingNumber) {
      log(chalk.red('[!] Método "code" elegido pero no hay número. Vuelve al panel e ingresa tu número con código de país.'));
      return;
    }
    try {
      await new Promise((r) => setTimeout(r, 3000));
      const code = await sock.requestPairingCode(pairingNumber);
      const pretty = String(code).match(/.{1,4}/g)?.join('-') || code;
      console.log('');
      console.log(chalk.bgRed.white.bold('  CÓDIGO DE VINCULACIÓN  '));
      console.log(chalk.yellow.bold(`\n      ${pretty}\n`));
      console.log(chalk.gray('En WhatsApp: Dispositivos vinculados > Vincular con el número de teléfono.'));
      console.log('');
    } catch (err) {
      log(chalk.red(`[!] No se pudo generar el código: ${err.message}`));
    }
  }

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      if (method === 'code') {
        requestPairingCodeIfNeeded();
      } else {
        console.log(chalk.yellow('\nEscanea este QR con WhatsApp (Dispositivos vinculados > Vincular dispositivo):\n'));
        qrcodeTerminal.generate(qr, { small: true });
        console.log(chalk.gray('\nEl QR expira en ~20 segundos. Si no lo escaneas, se genera uno nuevo.\n'));
      }
    }

    if (connection === 'open') {
      reconnectAttempts = 0;
      markStarted();
      log(chalk.green.bold('✅ CONECTADO a WhatsApp.'));
      log(chalk.gray(`Bot listo. Prefijo: "${settings.prefix}" · Comandos: ${'.menu'}`));
      // Guardar los ajustes de emparejamiento para la próxima vez
      saveSettings({ pairing: { method, number: pairingNumber } });
      // Cachear la lista de grupos (para .grupos y el panel)
      sock.groupFetchAllParticipating()
        .then((all) => {
          const list = registerAll(all);
          log(chalk.gray(`Grupos detectados: ${list.length} (ver con .grupos)`));
        })
        .catch((err) => log(chalk.yellow(`[!] No se pudo leer la lista de grupos: ${err.message}`)));
    }

    if (connection === 'close') {
      const err = lastDisconnect?.error;
      const statusCode = err instanceof Boom ? err.output?.statusCode : err?.output?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;
      log(chalk.yellow(`Conexión cerrada (código ${statusCode ?? 'desconocido'}).`));

      if (loggedOut) {
        console.log(chalk.red.bold('\n⛔ La sesión fue cerrada o desvinculada.'));
        console.log(chalk.yellow(`Borra la sesión y vincula de nuevo:`));
        console.log(chalk.gray(`  rm -rf sessions/${sessionName}   (o la opción 7 del panel)\n`));
        process.exit(1);
      }
      if (reconnectAttempts >= MAX_RECONNECT) {
        log(chalk.red(`Se alcanzó el máximo de reintentos (${MAX_RECONNECT}). Saliendo.`));
        process.exit(1);
      }
      reconnectAttempts += 1;
      const wait = Math.min(2 ** reconnectAttempts, 30);
      log(chalk.yellow(`Reintentando conexión en ${wait}s… (intento ${reconnectAttempts}/${MAX_RECONNECT})`));
      setTimeout(() => connect().catch((e) => { console.error(e); process.exit(1); }), wait * 1000);
    }
  });

  sock.ev.on('creds.update', saveCreds);

  // ── Mensajes entrantes ───────────────────────────────────────────────
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    // Solo mensajes NUEVOS. 'append' sería historial y re-reenviaría links viejos.
    if (type !== 'notify') return;
    for (const msg of messages || []) {
      // Ignora mensajes del sistema / protocolos silenciosamente
      if (!msg?.message) continue;
      // Ignora mensajes de más de 3 minutos (por si acaso)
      const ts = Number(msg.messageTimestamp?.low ?? msg.messageTimestamp ?? 0) * 1000;
      if (ts && Date.now() - ts > 3 * 60 * 1000) continue;
      handleMessage(sock, msg, { logger: log }).catch((err) => {
        log(chalk.red(`[handler] ${err.message}`));
      });
    }
  });

  // ── Bienvenida / despedida ───────────────────────────────────────────
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    try {
      const gset = getGroupSettings(id);
      if (!gset.welcome) return;
      const meta = await getMetadata(sock, id).catch(() => null);
      const groupName = meta?.subject || id;
      for (const participant of participants || []) {
        const userDigits = digits(typeof participant === 'string' ? participant : participant.id);
        const userJid = jidNormalizedUser(typeof participant === 'string' ? participant : participant.id);
        const template = gset.customWelcome
          || (action === 'add'
            ? '👋 ¡Bienvenido, @user! Eres nuevo en *{group}*. Lee las reglas y pasa un buen rato. 🎉'
            : '👋 @user salió de *{group}*. ¡Hasta luego!');
        const text = template.replace(/\{user\}/g, `@${userDigits}`).replace(/\{group\}/g, groupName);
        await sock.sendMessage(id, { text, mentions: [userJid] }).catch(() => {});
      }
    } catch (err) {
      log(chalk.yellow(`[welcome] ${err.message}`));
    }
  });

  return sock;
}

// ── Apagado limpio ──────────────────────────────────────────────────────
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    console.log(chalk.yellow('\nApagando el bot…'));
    process.exit(0);
  });
}

connect().catch((err) => {
  console.error(chalk.red('Error fatal al iniciar el bot:'), err);
  process.exit(1);
});
