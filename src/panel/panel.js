'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawn } = require('child_process');
const chalk = require('chalk');

const { ROOT, fmtUptime } = require('../core/util');
const { loadSettings, saveSettings } = require('../config');
const { resolveChatPick, formatGroupsList } = require('../core/pickChat');
const { cleanTmp } = require('../core/store');
const { getStats } = require('../core/stats');
const { isConfigured: ytConfigured } = require('../core/youtube');
const { printBanner } = require('./banner');

const IS_TERMUX = fs.existsSync('/data/data/com.termux/files/usr') || !!process.env.TERMUX_VERSION;
const SESSIONS_DIR = path.join(ROOT, 'sessions');

// ── Estado del proceso hijo ─────────────────────────────────────────────
let child = null;
let consoleMode = false;
const logBuffer = [];

function addLog(line) {
  const clean = String(line).replace(/\r/g, '');
  if (!clean.trim()) return;
  logBuffer.push(clean);
  if (logBuffer.length > 400) logBuffer.shift();
  if (consoleMode) process.stdout.write(clean.endsWith('\n') ? clean : clean + '\n');
}

function pipeChild(c) {
  const onData = (d) => String(d).split('\n').forEach(addLog);
  c.stdout?.on('data', onData);
  c.stderr?.on('data', onData);
  c.on('exit', (code, signal) => {
    addLog(chalk.yellow(`[panel] El bot se detuvo (código ${code ?? signal ?? '?'}).`));
    const was75 = code === 75;
    child = null;
    consoleMode = false;
    if (was75) {
      addLog(chalk.cyan('[panel] Reinicio automático solicitado…'));
      startBotChild();
    }
  });
}

function startBotChild() {
  const settings = loadSettings();
  const method = settings.pairing?.method || 'qr';
  const number = settings.pairing?.number || '';
  const session = settings.session || 'principal';
  const args = ['src/bot.js', '--session', session, '--method', method];
  if (method === 'code' && number) args.push('--number', number);
  const c = spawn(process.execPath, args, { cwd: ROOT, env: process.env });
  pipeChild(c);
  child = c;
  addLog(chalk.green(`[panel] Bot iniciado (pid ${c.pid}) · sesión "${session}" · método ${method}.`));
}

function stopBotChild(signal = 'SIGTERM') {
  if (!child) return false;
  try { child.kill(signal); } catch { /* ya murió */ }
  child = null;
  return true;
}

// ── Entrada por terminal (cola de líneas; robusta también con stdin por pipe) ─
let rl = null;
const lineBuffer = [];
let waitingResolver = null;

function onLine(line) {
  if (waitingResolver) {
    const resolve = waitingResolver;
    waitingResolver = null;
    resolve(line);
  } else {
    lineBuffer.push(line);
  }
}

const q = (prompt) => {
  process.stdout.write(chalk.gray(prompt));
  if (lineBuffer.length) return Promise.resolve(lineBuffer.shift());
  return new Promise((res) => { waitingResolver = res; });
};
const pause = () => q('\nPresiona Enter para continuar…');

function printHeader(settings) {
  const s = getStats();
  const dot = child ? chalk.green('● ENCENDIDO') : chalk.gray('○ APAGADO');
  const pid = child ? chalk.gray(` (pid ${child.pid})`) : '';
  const bridge = settings.bridge?.enabled ? chalk.green('ON') : chalk.gray('OFF');
  const uptime = fmtUptime(Date.now() - (s.startedAt || Date.now()));
  console.log('  ' + dot + pid + chalk.gray(`   |   Sesión: ${settings.session}   |   Puente: ${bridge}   |   Activo: ${uptime}`));
  console.log(chalk.red('   ───────────────────────────────────────────'));
}

function printMainMenu() {
  console.log(`
  ${chalk.bold('PANEL DE CONTROL')} ${chalk.gray('— usa el número y Enter')}

   ${chalk.whiteBright('1')}  Start            Iniciar el bot (vinculación QR o código de 8 dígitos)
   ${chalk.whiteBright('2')}  Consola          Logs en vivo del bot (r reinicia · x detiene · d dashboard)
   ${chalk.whiteBright('3')}  Personalizar     Nombre, prefijo, dueño, modo, menú… y ${chalk.yellowBright('GRUPOS')} (puente)
   ${chalk.whiteBright('4')}  Sesiones         Ver, cambiar, crear y eliminar sesiones
   ${chalk.whiteBright('5')}  Actualizar       git pull + npm install
   ${chalk.whiteBright('6')}  Dependencias     Instalar ffmpeg, yt-dlp y más (Termux)
   ${chalk.whiteBright('7')}  Eliminar datos   Caché, sesiones, ajustes o fábrica
   ${chalk.whiteBright('8')}  Detener          Detiene el bot si está encendido
   ${chalk.whiteBright('0')}  Salir            Cierra el panel (detiene el bot)
`);
}

// ── 1. Iniciar ───────────────────────────────────────────────────────────
async function optionStart() {
  if (child) {
    console.log(chalk.yellow('\nEl bot ya está encendido. Usa la opción 2 (Consola) o 8 (Detener).'));
    return pause();
  }
  console.log('\n¿Cómo quieres vincular el bot?\n');
  console.log('  [1] Código QR (lo escaneas con el celular)');
  console.log('  [2] Código de 8 dígitos (ideal para Termux, escribes el número)\n');
  const m = (await q('Elige 1 o 2: ')).trim();
  if (m === '2') {
    const raw = await q('Tu número con código de país (ej. 5491155555555): ');
    const number = String(raw).replace(/\D/g, '');
    if (number.length < 8) {
      console.log(chalk.red('Número inválido.'));
      return pause();
    }
    saveSettings({ pairing: { method: 'code', number }, session: loadSettings().session });
    console.log(chalk.green(`\n✅ Guardado. Enciende el bot y en el teléfono: WhatsApp > Dispositivos vinculados > Vincular con el número.`));
  } else {
    saveSettings({ pairing: { method: 'qr' } });
    console.log(chalk.green('\n✅ Método QR seleccionado.'));
  }
  startBotChild();
  console.log(chalk.gray('\nEl bot está arrancando. Abre la opción 2 para ver los logs y escanear el QR.'));
  await pause();
}

// ── 2. Consola / Dashboard ───────────────────────────────────────────────
async function optionConsole() {
  if (!child) {
    console.log(chalk.yellow('\nEl bot no está encendido. Usa la opción 1 (Start) primero.'));
    return pause();
  }
  if (!process.stdin.isTTY) {
    console.log(chalk.gray('\n' + logBuffer.slice(-60).join('\n')));
    return pause();
  }
  consoleMode = true;
  console.log(chalk.cyan('\n─── CONSOLA EN VIVO ───'));
  console.log(chalk.gray('[q] volver al menú   [r] reiniciar   [x] detener   [d] dashboard'));
  console.log(chalk.gray('───────────────────────'));
  console.log(logBuffer.slice(-25).join('\n'));

  process.stdin.setRawMode(true);
  process.stdin.resume();

  await new Promise((resolve) => {
    const cleanup = (reason) => {
      process.stdin.removeListener('data', onKey);
      try { process.stdin.setRawMode(false); } catch { /* noop */ }
      consoleMode = false;
      console.log(chalk.cyan(`\n─── ${reason} ───\n`));
      resolve();
    };
    const onKey = (input) => {
      const key = String(input).toLowerCase();
      if (key === '\u0003') { // Ctrl+C (el modo raw desactiva SIGINT)
        addLog(chalk.yellow('[panel] Ctrl+C — deteniendo bot y saliendo…'));
        stopBotChild('SIGTERM');
        try { process.stdin.setRawMode(false); } catch { /* noop */ }
        process.exit(0);
      }
      if (key === 'q') cleanup('Consola cerrada');
      else if (key === 'r') { addLog(chalk.cyan('[panel] Reiniciando…')); stopBotChild('SIGTERM'); startBotChild(); }
      else if (key === 'x') { addLog(chalk.yellow('[panel] Deteniendo bot…')); stopBotChild('SIGTERM'); cleanup('Bot detenido'); }
      else if (key === 'd') showDashboard();
    };
    process.stdin.on('data', onKey);
  });
}

/** Imprime una captura del estado del bot (stats guardadas por el proceso hijo). */
function showDashboard() {
  const s = getStats();
  const settings = loadSettings();
  const b = settings.bridge || {};
  const uptime = fmtUptime(Date.now() - (s.startedAt || Date.now()));
  console.log('\x1b[2J\x1b[H'); // limpiar pantalla
  console.log(chalk.red.bold('  🪚 SUPER BOT — DASHBOARD\n'));
  console.log(`   ${chalk.gray('PID')}           ${child ? child.pid : '—'}`);
  console.log(`   ${chalk.gray('Activo')}        ${uptime}`);
  console.log(`   ${chalk.gray('Mensajes')}      ${s.messages}`);
  console.log(`   ${chalk.gray('Comandos')}      ${s.commands}`);
  console.log(`   ${chalk.gray('Reenvíos')}      ${s.forwarded}`);
  console.log(`   ${chalk.gray('Sesión')}        ${settings.session}`);
  console.log(`   ${chalk.gray('Puente')}        ${b.enabled ? `ON (${b.media}) · ${b.sourceName || 'origen'} → ${b.destinationName || 'destino'}` : 'OFF'}`);
  console.log(`   ${chalk.gray('Último error')}  ${s.lastError ? `${s.lastError.message.slice(0, 80)} (${s.lastError.at})` : 'ninguno ✅'}`);
  console.log(chalk.gray('\n   Pulsa [d] para refrescar · [q] volver al menú\n'));
}

// ── 3. Personalizar ──────────────────────────────────────────────────────
async function optionPersonalizar() {
  while (true) {
    const s = loadSettings();
    console.log(chalk.red.bold('\n── PERSONALIZAR EL BOT ─────────────────'));
    console.log(`  1) Nombre del bot        ${chalk.gray('(actual: ' + s.botName + ')')}`);
    console.log(`  2) Prefijo               ${chalk.gray('(actual: "' + (s.prefix || '') + '")')}`);
    console.log(`  3) Número del dueño      ${chalk.gray('(actual: ' + (s.ownerNumber ? '+' + s.ownerNumber : 'la cuenta vinculada') + ')')}`);
    console.log(`  4) Modo                  ${chalk.gray('(actual: ' + s.mode + ')')}`);
    console.log(`  5) Tema del menú         ${chalk.gray('(actual: ' + s.menuTheme + ')')}`);
    console.log(`  6) Máx. descarga (MB)    ${chalk.gray('(actual: ' + s.maxDownloadMB + ')')}`);
    console.log(`  ${chalk.yellowBright('8) 🌉 GRUPOS — Puente de reenvío (origen → destino)')}`);
    console.log('  0) Volver');
    const ans = (await q(chalk.red('» '))).trim();

    if (ans === '0') return;
    else if (ans === '1') {
      const v = await q('Nuevo nombre: ');
      if (v.trim()) { saveSettings({ botName: v.trim().slice(0, 40) }); console.log(chalk.green('✅ Listo.')); }
    } else if (ans === '2') {
      const v = await q('Nuevo prefijo (ej: . ! / · vacío = sin prefijo): ');
      saveSettings({ prefix: v.trim() });
      console.log(chalk.green('✅ Prefijo actualizado.'));
    } else if (ans === '3') {
      const v = await q('Número con código de país (solo dígitos, ej: 5491155555555): ');
      const d = String(v).replace(/\D/g, '');
      if (d.length >= 8) { saveSettings({ ownerNumber: d }); console.log(chalk.green('✅ Dueño: +' + d)); }
      else console.log(chalk.red('Número inválido.'));
    } else if (ans === '4') {
      const v = (await q('Modo (publico/privado): ')).trim().toLowerCase();
      if (['publico', 'público', 'privado'].includes(v)) { saveSettings({ mode: v.startsWith('priv') ? 'privado' : 'publico' }); console.log(chalk.green('✅ Modo guardado.')); }
      else console.log(chalk.red('Modo inválido.'));
    } else if (ans === '5') {
      const v = (await q('Tema (denji/neon/simple): ')).trim().toLowerCase();
      if (['denji', 'neon', 'simple'].includes(v)) {
        saveSettings({ menuTheme: v });
        console.log(chalk.green('✅ Tema "' + v + '". Así se verá el .menu:\n'));
        try {
          const { renderMenu } = require('../menu');
          const { listCommands } = require('../commands');
          console.log(renderMenu({ settings: loadSettings(), commands: listCommands(), stats: getStats(), filter: '' }));
        } catch { /* preview opcional */ }
        await pause();
      } else console.log(chalk.red('Tema inválido.'));
    } else if (ans === '6') {
      const v = parseInt(await q('Máximo MB (10-200): '), 10);
      if (Number.isFinite(v) && v >= 10 && v <= 200) { saveSettings({ maxDownloadMB: v }); console.log(chalk.green('✅ Límite guardado.')); }
      else console.log(chalk.red('Número inválido.'));
    } else if (ans === '8') {
      await optionGrupos();
    } else {
      console.log(chalk.yellow('Opción inválida.'));
    }
  }
}

// ── 8 (sub). GRUPOS: puente de reenvío ─────────────────────────────────
async function showBridgeState() {
  const s = loadSettings();
  const b = s.bridge;
  const yt = s.youtube || {};
  const privacidad = { public: 'público', unlisted: 'no listado', private: 'privado' }[yt.privacyStatus] || yt.privacyStatus;
  console.log(chalk.red.bold('\n── 🌉 GRUPOS · PUENTE DE REENVÍO ──────────'));
  console.log(`   Estado   : ${b.enabled ? chalk.green('ACTIVADO') : chalk.gray('desactivado')}`);
  console.log(`   📤 Origen : ${b.sourceName || b.source || chalk.gray('sin configurar')}`);
  console.log(`   💬 WhatsApp: ${b.destinationName || b.destination || chalk.gray('sin configurar')}`);
  console.log(`   🎚️ Tipo WA : ${b.media}`);
  console.log(`   📺 YouTube : ${yt.enabled ? chalk.green(`ACTIVADO (${privacidad})`) : chalk.gray('desactivado')}${yt.enabled && !ytConfigured() ? chalk.yellow(' ⚠️ sin vincular (npm run ytauth)') : ''}`);
  console.log(`   👤 Disparo : ${b.ownerOnly ? 'solo yo (dueño)' : 'cualquiera en el origen'}`);
  console.log(`   ✏️ Caption : ${b.caption === 'off' ? 'desactivado' : b.caption}`);
}

async function pickChatInteractive(label) {
  console.log('');
  console.log(formatGroupsList().replace(/\*/g, ''));
  const raw = await q(`\n${label} — elige un número de la lista, pega un JID, escribe un número telefónico o el nombre del grupo:\n» `);
  const pick = resolveChatPick(raw);
  if (pick.error) {
    console.log(chalk.red('❌ ' + pick.error));
    return null;
  }
  return pick;
}

async function optionGrupos() {
  while (true) {
    showBridgeState();
    console.log(`
  1) Ver grupos detectados
  2) Establecer ORIGEN  (grupo donde TÚ mandas los links)
  3) Establecer DESTINO (grupo o persona donde se reenvían)
  4) Tipo de envío
  5) Activar / desactivar puente
  6) Quién dispara: solo yo / cualquiera
  7) Caption (usa {title} {url} {platform} u "off")
  8) Borrar origen y destino
  9) 📺 YouTube — subir videos a tu canal
  0) Volver`);
    const ans = (await q(chalk.red('» '))).trim();

    if (ans === '0') return;
    else if (ans === '1') {
      console.log('\n' + formatGroupsList().replace(/\*/g, ''));
      await pause();
    } else if (ans === '2') {
      const pick = await pickChatInteractive('ORIGEN');
      if (pick) { saveSettings({ bridge: { source: pick.jid, sourceName: pick.name } }); console.log(chalk.green(`\n✅ Origen: ${pick.name}`)); }
      await pause();
    } else if (ans === '3') {
      const pick = await pickChatInteractive('DESTINO');
      if (pick) { saveSettings({ bridge: { destination: pick.jid, destinationName: pick.name } }); console.log(chalk.green(`\n✅ Destino: ${pick.name}`)); }
      await pause();
    } else if (ans === '4') {
      const v = (await q('Tipo (video/audio/documento/ambos): ')).trim().toLowerCase();
      if (['video', 'audio', 'documento', 'ambos'].includes(v)) { saveSettings({ bridge: { media: v } }); console.log(chalk.green('✅ Tipo: ' + v)); }
      else console.log(chalk.red('Tipo inválido.'));
    } else if (ans === '5') {
      const s = loadSettings();
      const b = s.bridge;
      const ytEnabled = !!s.youtube?.enabled;
      if (!b.enabled && (!b.source || (!b.destination && !ytEnabled))) {
        console.log(chalk.yellow('⚠️ Primero establece ORIGEN (2) y al menos un DESTINO: WhatsApp (3) o YouTube (9).'));
      } else {
        saveSettings({ bridge: { enabled: !b.enabled } });
        console.log(chalk.green(!b.enabled ? '✅ Puente ACTIVADO.' : '⛔ Puente desactivado.'));
      }
    } else if (ans === '9') {
      await optionYouTube();
    } else if (ans === '6') {
      const b = loadSettings().bridge;
      saveSettings({ bridge: { ownerOnly: !b.ownerOnly } });
      console.log(chalk.green(!b.ownerOnly ? '✅ Ahora cualquier mensaje del origen dispara el puente.' : '✅ Ahora solo TUS mensajes disparan el puente.'));
    } else if (ans === '7') {
      const v = await q('Caption (o "off"): ');
      if (v.trim()) { saveSettings({ bridge: { caption: v.trim() } }); console.log(chalk.green('✅ Caption guardado.')); }
    } else if (ans === '8') {
      saveSettings({ bridge: { enabled: false, source: null, sourceName: '', destination: null, destinationName: '' } });
      console.log(chalk.green('🧹 Origen y destino borrados; puente desactivado.'));
      await pause();
    } else {
      console.log(chalk.yellow('Opción inválida.'));
    }
  }
}

// ── 9 (sub). YouTube: subida automática al canal ───────────────────────
const YT_STEPS = `
📋 Cómo vincular tu cuenta de YouTube (una sola vez)

  1. Entra a https://console.cloud.google.com/ y crea un proyecto
  2. "Biblioteca de APIs" → habilita *YouTube Data API v3*
  3. "Pantalla de consentimiento OAuth" → External → ponle un nombre
     y añade TU correo como usuario de prueba
     (o publica la app a "Producción" → el token no caduca a los 7 días)
  4. "Credenciales" → "Crear ID de cliente OAuth" → *Aplicación web*
     → "URI de redireccionamiento autorizado":  http://localhost:8787/callback
  5. En Termux ejecuta:  npm run ytauth
  6. Pega el client_id y el client_secret cuando los pida
  7. Autoriza en el navegador del teléfono y vuelve aquí

Después: opción 1 de este menú para activar la subida.
`;

const YT_PRIVACY_ES = { public: 'público 🌍', unlisted: 'no listado 🔗', private: 'privado 🔒' };

async function showYouTubeState() {
  const s = loadSettings();
  const yt = s.youtube || {};
  const linked = ytConfigured();
  console.log(chalk.red.bold('\n── 📺 YOUTUBE · SUBIDA AL CANAL ────────────'));
  console.log(`   Credenciales : ${linked ? chalk.green('configuradas') : chalk.red('faltan (opción 5)')}`);
  console.log(`   Subida       : ${yt.enabled ? chalk.green('ACTIVADA') : chalk.gray('desactivada')}`);
  console.log(`   Privacidad   : ${YT_PRIVACY_ES[yt.privacyStatus] || yt.privacyStatus}`);
  console.log(`   Título       : ${yt.title || '{title}'}`);
  console.log(`   Descripción  : ${(yt.description || '').replace(/\n/g, ' | ').slice(0, 100)}`);
  console.log(chalk.gray('   Cuota: 1600/10000 unidades por video (≈6 videos/día)'));
}

async function optionYouTube() {
  while (true) {
    showYouTubeState();
    console.log(`
  1) Activar / desactivar subida
  2) Privacidad (publico / no listado / privado)
  3) Título del video (plantilla: {title} {url} {platform})
  4) Descripción del video (plantilla; "default" = la de fábrica)
  5) Cómo vincular (instrucciones paso a paso)
  0) Volver`);
    const ans = (await q(chalk.red('» '))).trim();

    if (ans === '0') return;
    else if (ans === '1') {
      const yt = loadSettings().youtube;
      if (!yt.enabled && !ytConfigured()) {
        console.log(chalk.yellow('\n⚠️ Primero vincula tu cuenta (opción 5) y ejecuta npm run ytauth.'));
        await pause();
        continue;
      }
      saveSettings({ youtube: { enabled: !yt.enabled } });
      console.log(chalk.green(!yt.enabled ? '✅ Subida a YouTube ACTIVADA.' : '⛔ Subida desactivada.'));
    } else if (ans === '2') {
      const v = (await q('Privacidad (publico/no listado/privado): ')).trim().toLowerCase();
      const map = { publico: 'public', public: 'public', 'no listado': 'unlisted', nolistado: 'unlisted', unlisted: 'unlisted', privado: 'private', private: 'private' };
      if (map[v]) { saveSettings({ youtube: { privacyStatus: map[v] } }); console.log(chalk.green('✅ Privacidad: ' + map[v])); }
      else console.log(chalk.red('Valor inválido.'));
    } else if (ans === '3') {
      const v = await q('Plantilla de título (o "default" para {title}): ');
      if (v.trim()) {
        saveSettings({ youtube: { title: v.trim().toLowerCase() === 'default' ? '{title}' : v.trim().slice(0, 100) } });
        console.log(chalk.green('✅ Título guardado.'));
      }
    } else if (ans === '4') {
      const v = await q('Descripción del video ("default" = la de fábrica): ');
      if (v.trim()) {
        saveSettings({ youtube: { description: v.trim().toLowerCase() === 'default' ? '🎬 {title}\n🔗 {url}' : v.trim().slice(0, 5000) } });
        console.log(chalk.green('✅ Descripción guardada.'));
      }
    } else if (ans === '5') {
      console.log(YT_STEPS);
      await pause();
    } else {
      console.log(chalk.yellow('Opción inválida.'));
    }
  }
}

// ── 4. Sesiones ──────────────────────────────────────────────────────────
function sessionNames() {
  try { return fs.readdirSync(SESSIONS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
}

async function optionSesiones() {
  while (true) {
    const active = loadSettings().session;
    const list = sessionNames();
    console.log(chalk.red.bold('\n── SESIONES ────────────────────────────'));
    if (list.length) {
      list.forEach((n, i) => {
        const mark = n === active ? chalk.green(' ● activa') : '';
        const paired = fs.existsSync(path.join(SESSIONS_DIR, n, 'creds.json')) ? '' : chalk.gray(' (sin vincular)');
        console.log(`  ${i + 1}) ${n}${mark}${paired}`);
      });
    } else {
      console.log('  (no hay sesiones todavía)');
    }
    console.log(`
  1) Cambiar sesión activa
  2) Crear sesión nueva
  3) Eliminar una sesión
  4) Eliminar TODAS las sesiones
  0) Volver`);
    const ans = (await q(chalk.red('» '))).trim();
    if (ans === '0') return;
    else if (ans === '1') {
      const n = await pickSession(list);
      if (n) { saveSettings({ session: n }); console.log(chalk.green(`✅ Sesión activa: ${n} (se usará al iniciar el bot)`)); }
    } else if (ans === '2') {
      const n = (await q('Nombre de la nueva sesión: ')).trim().replace(/[^\w-]/g, '');
      if (n) { fs.mkdirSync(path.join(SESSIONS_DIR, n), { recursive: true }); saveSettings({ session: n }); console.log(chalk.green(`✅ Sesión "${n}" creada y activada.`)); }
      else console.log(chalk.red('Nombre inválido.'));
    } else if (ans === '3') {
      const n = await pickSession(list);
      if (n && (await confirm(`¿Borrar la sesión "${n}"? (si/no): `))) {
        fs.rmSync(path.join(SESSIONS_DIR, n), { recursive: true, force: true });
        if (loadSettings().session === n) saveSettings({ session: 'principal' });
        console.log(chalk.green('🗑️ Sesión borrada.'));
      }
    } else if (ans === '4') {
      if (await confirm('¿Borrar TODAS las sesiones? Tendrás que vincular de nuevo. (si/no): ')) {
        for (const n of sessionNames()) fs.rmSync(path.join(SESSIONS_DIR, n), { recursive: true, force: true });
        saveSettings({ session: 'principal' });
        console.log(chalk.green('🗑️ Todas las sesiones fueron borradas.'));
      }
    }
  }
}

async function pickSession(list) {
  if (!list.length) { console.log(chalk.yellow('No hay sesiones.')); return null; }
  const raw = await q(`Elige sesión (1-${list.length}) o nombre: `);
  const idx = parseInt(raw, 10) - 1;
  if (Number.isFinite(idx) && list[idx]) return list[idx];
  const t = String(raw).trim();
  if (list.includes(t)) return t;
  console.log(chalk.red('Sesión no encontrada.'));
  return null;
}

// ── 5. Actualizar ────────────────────────────────────────────────────────
function runCmd(cmd, args, label) {
  return new Promise((resolve) => {
    console.log(chalk.gray(`\n$ ${cmd} ${args.join(' ')}`));
    const c = spawn(cmd, args, { cwd: ROOT, stdio: 'inherit', env: process.env });
    c.on('exit', (code) => { console.log(chalk.gray(`→ (${label}) código ${code}`)); resolve(code === 0); });
    c.on('error', () => { console.log(chalk.red(`No se pudo ejecutar ${cmd}.`)); resolve(false); });
  });
}

async function optionActualizar() {
  console.log('\n🔄 Actualizando desde GitHub…');
  const ok = await runCmd('git', ['pull', '--ff-only'], 'git pull');
  if (!ok) {
    console.log(chalk.yellow('git pull falló (¿hay cambios locales o sin red?). Continúo con npm install…'));
  }
  if (await confirm('¿Instalar/actualizar dependencias con npm install? (s/N): ')) {
    await runCmd('npm', ['install', '--no-audit', '--no-fund'], 'npm install');
  }
  console.log(chalk.green('✅ Actualización terminada.'));
  await pause();
}

// ── 6. Dependencias (Termux) ─────────────────────────────────────────────
async function optionInstalar() {
  if (IS_TERMUX) {
    console.log(chalk.cyan('\n📦 Instalando dependencias en Termux…\n'));
    await runCmd('pkg', ['update', '-y'], 'pkg update');
    await runCmd('pkg', ['install', '-y', 'git', 'nodejs', 'ffmpeg', 'python'], 'pkg install');
    const okPip = await runCmd('pip', ['install', '-U', 'yt-dlp'], 'pip yt-dlp');
    if (!okPip) await runCmd('python', ['-m', 'pip', 'install', '-U', 'yt-dlp'], 'python -m pip yt-dlp');
    await runCmd('npm', ['install', '--no-audit', '--no-fund'], 'npm install');
    console.log(chalk.green('\n✅ Todo instalado. Ya puedes iniciar el bot (opción 1).'));
  } else {
    console.log(chalk.yellow('\nNo parece Termux. Instala manualmente:'));
    console.log('  Debian/Ubuntu : sudo apt update && sudo apt install -y ffmpeg python3 python3-pip && pip3 install -U yt-dlp');
    console.log('  macOS (brew)  : brew install ffmpeg yt-dlp');
    console.log('  y luego       : npm install');
    if (await confirm('\n¿Intentar apt-get install ffmpeg ahora? (s/N): ')) {
      await runCmd('sudo', ['apt-get', 'update'], 'apt-get update');
      await runCmd('sudo', ['apt-get', 'install', '-y', 'ffmpeg', 'python3-pip'], 'apt-get install');
      await runCmd('pip3', ['install', '-U', 'yt-dlp'], 'pip3 yt-dlp');
    }
  }
  await pause();
}

// ── 7. Eliminar datos ────────────────────────────────────────────────────
async function confirm(prompt) {
  const a = (await q(chalk.yellow(prompt))).trim().toLowerCase();
  return a === 'si' || a === 'sí' || a === 's' || a === 'yes' || a === 'y';
}

function rmDirContents(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    if (f === '.gitkeep') continue;
    fs.rmSync(path.join(dir, f), { recursive: true, force: true });
  }
}

async function optionEliminar() {
  while (true) {
    console.log(chalk.red.bold('\n── ELIMINAR DATOS ──────────────────────'));
    console.log(`  1) Borrar archivos temporales (tmp/)
  2) Borrar sesión activa
  3) Borrar TODAS las sesiones
  4) Borrar datos (ajustes, advertidos, caché, stats — NO sesiones)
  5) FÁBRICA: tmp + datos + ajustes + TODAS las sesiones
  0) Volver`);
    const ans = (await q(chalk.red('» '))).trim();
    if (ans === '0') return;
    else if (ans === '1') {
      const n = cleanTmp();
      console.log(chalk.green(`🗑️ tmp/ limpiado (${n} archivos).`));
      await pause();
    } else if (ans === '2') {
      const active = loadSettings().session;
      if (await confirm(`¿Borrar la sesión activa "${active}"? Tendrás que vincular de nuevo. (si/no): `)) {
        fs.rmSync(path.join(SESSIONS_DIR, active), { recursive: true, force: true });
        console.log(chalk.green('🗑️ Sesión activa borrada.'));
      }
      await pause();
    } else if (ans === '3') {
      if (await confirm('¿Borrar TODAS las sesiones? (si/no): ')) {
        rmDirContents(SESSIONS_DIR);
        console.log(chalk.green('🗑️ Todas las sesiones borradas.'));
      }
      await pause();
    } else if (ans === '4') {
      if (await confirm('¿Borrar ajustes, advertidos, caché de grupos y stats? (las sesiones se conservan) (si/no): ')) {
        for (const f of ['settings.json', 'warns.json', 'groups.json', 'stats.json', 'youtube-credentials.json', 'youtube-token.json']) {
          try { fs.unlinkSync(path.join(ROOT, 'data', f)); } catch { /* no existe */ }
        }
        console.log(chalk.green('🗑️ Datos borrados. Los ajustes vuelven a sus valores por defecto.'));
      }
      await pause();
    } else if (ans === '5') {
      if (await confirm('⚠️ FÁBRICA: se borrará TODO (tmp + datos + ajustes + TODAS las sesiones). ¿Continuar? (si/no): ')) {
        cleanTmp();
        rmDirContents(SESSIONS_DIR);
        for (const f of ['settings.json', 'warns.json', 'groups.json', 'stats.json', 'youtube-credentials.json', 'youtube-token.json']) {
          try { fs.unlinkSync(path.join(ROOT, 'data', f)); } catch { /* no existe */ }
        }
        console.log(chalk.green('🗑️ El bot quedó de fábrica.'));
      }
      await pause();
    } else {
      console.log(chalk.yellow('Opción inválida.'));
    }
  }
}

// ── 8. Detener ───────────────────────────────────────────────────────────
async function optionDetener() {
  if (child) {
    stopBotChild('SIGTERM');
    console.log(chalk.yellow('\n⛔ Bot detenido.'));
  } else {
    console.log(chalk.gray('\nEl bot no estaba encendido.'));
  }
  await pause();
}

// ── Arranque del panel ───────────────────────────────────────────────────
async function start() {
  rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.on('line', onLine);
  console.clear?.();
  try {
    while (true) {
      const settings = loadSettings();
      printBanner();
      printHeader(settings);
      printMainMenu();
      const ans = (await q(chalk.red('» '))).trim();
      try {
        switch (ans) {
          case '1': await optionStart(); break;
          case '2': await optionConsole(); break;
          case '3': await optionPersonalizar(); break;
          case '4': await optionSesiones(); break;
          case '5': await optionActualizar(); break;
          case '6': await optionInstalar(); break;
          case '7': await optionEliminar(); break;
          case '8': await optionDetener(); break;
          case '0':
            if (child) { stopBotChild('SIGTERM'); console.log(chalk.yellow('\n⛔ Bot detenido.')); }
            console.log(chalk.red.bold('\n👋 ¡Hasta luego! Que rinda el día.\n'));
            rl.close();
            process.exit(0);
          default:
            console.log(chalk.yellow('\nOpción inválida. Escribe un número del 0 al 8.'));
            await pause();
        }
      } catch (err) {
        console.log(chalk.red(`\nError en la opción ${ans}: ${err.message}`));
        await pause();
      }
    }
  } finally {
    rl.close();
  }
}

module.exports = { start };
