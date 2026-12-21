'use strict';

const { loadSettings, isOwnerJid, isFromMe } = require('./config');
const { findCommand } = require('./commands');
const { handleBridge } = require('./features/bridge');
const { extractText, getQuotedMessage, getContextInfo, isGroupJid, digits } = require('./core/util');
const { getMetadata, isAdminJid, isBotAdminJid } = require('./core/groupMeta');
const { getGroup, getGroupSettings, upsertGroup } = require('./core/groups');
const { bump, setError } = require('./core/stats');

/**
 * Punto central de mensajes entrantes.
 * Flujo: anti-spam del bot → puente de reenvío → antilink → comandos.
 */
async function handleMessage(sock, msg, { logger = console.log } = {}) {
  try {
    const from = msg?.key?.remoteJid;
    if (!from || from === 'status@broadcast') return;
    if (from.endsWith('@newsletter')) return;
    if (msg.message?.protocolMessage) return; // borrados/ephemeral updates

    const chat = from;
    const isGroup = isGroupJid(chat);
    const fromMe = isFromMe(msg);
    const senderJid = fromMe
      ? (sock.user?.id || chat)
      : (isGroup ? (msg.key?.participant || msg.participant || chat) : chat);

    const settings = loadSettings();
    const senderIsOwner = fromMe || isOwnerJid(senderJid, settings, sock);
    const text = extractText(msg);

    bump('messages');

    // ── Caché de grupos (dispara y olvida) ─────────────────────────────
    if (isGroup && !getGroup(chat)) {
      getMetadata(sock, chat)
        .then((meta) => upsertGroup(chat, { subject: meta?.subject, size: meta?.participants?.length }))
        .catch(() => upsertGroup(chat, {}));
    }

    const quoted = getQuotedMessage(msg);
    const contextInfo = getContextInfo(msg);

    const ctx = {
      sock,
      msg,
      chat,
      from: chat,
      sender: senderJid,
      senderDigits: digits(senderJid),
      pushName: msg.pushName || 'Usuario',
      isGroup,
      fromMe,
      isOwner: senderIsOwner,
      isAdmin: false,
      isBotAdmin: false,
      args: [],
      text: '',
      prefix: settings.prefix,
      command: '',
      settings,
      quoted,
      contextInfo,
      logger,
      reply: (t, extra) => sock.sendMessage(chat, { text: String(t), ...(extra || {}) }, { quoted: msg }),
      react: async (emoji) => {
        try { await sock.sendMessage(chat, { react: { text: emoji, key: msg.key } }); } catch { /* reaccionar no es crítico */ }
      }
    };

    // ── 1) PUENTE de reenvío (no requiere prefijo) ─────────────────────
    if (text) {
      const bridge = settings.bridge || {};
      if (bridge.enabled && bridge.source === chat) {
        // Mensajes enviados por el propio bot nunca disparan el puente
        const botDigits = digits(sock?.user?.id || '');
        const isSelfBot = !fromMe && botDigits && digits(senderJid) === botDigits;
        if (!isSelfBot) {
          await handleBridge({ ...ctx, text });
        }
      }
    }

    // ── 2) Antilink (grupos) ───────────────────────────────────────────
    if (isGroup && text && !senderIsOwner && /https?:\/\//i.test(text)) {
      const gset = getGroupSettings(chat);
      if (gset.antilink) {
        const meta = await getMetadata(sock, chat).catch(() => null);
        const senderIsAdmin = meta ? isAdminJid(meta, senderJid) : false;
        if (!senderIsAdmin) {
          try {
            await sock.sendMessage(chat, { delete: msg.key });
            await sock.sendMessage(chat, {
              text: `🚫 @${digits(senderJid)}, los enlaces están bloqueados en este grupo. (.antilink off para desactivar)`,
              mentions: [senderJid]
            });
          } catch (err) {
            logger(`[antilink] No se pudo borrar el enlace: ${err.message}`);
          }
          return;
        }
      }
    }

    // ── 3) Comandos ────────────────────────────────────────────────────
    if (!text) return;
    const prefix = settings.prefix;
    let body = text.trim();
    if (prefix) {
      if (!body.startsWith(prefix)) return;
      body = body.slice(prefix.length);
    }
    const parts = body.trim().split(/\s+/).filter(Boolean);
    const command = (parts.shift() || '').toLowerCase();
    if (!command) return;

    const cmd = findCommand(command);
    if (!cmd) return;

    ctx.args = parts;
    ctx.text = parts.join(' ');
    ctx.command = cmd.name;

    // Modo privado: solo el dueño usa comandos
    if (settings.mode === 'privado' && !senderIsOwner) {
      await ctx.reply('🔒 El bot está en modo *privado*. Solo mi dueño puede usarme ahora.');
      return;
    }
    if (cmd.ownerOnly && !senderIsOwner) {
      await ctx.reply('🚫 Este comando es solo para mi dueño.');
      return;
    }
    if (cmd.groupOnly && !isGroup) {
      await ctx.reply('👥 Este comando solo funciona dentro de grupos.');
      return;
    }

    // Permisos de grupo
    if (isGroup) {
      const meta = await getMetadata(sock, chat).catch(() => null);
      if (meta) {
        ctx.isAdmin = senderIsOwner || isAdminJid(meta, senderJid);
        ctx.isBotAdmin = isBotAdminJid(meta, sock);
      } else {
        ctx.isAdmin = senderIsOwner;
      }
    }
    if (cmd.adminOnly && !ctx.isAdmin) {
      await ctx.reply('👑 Solo los administradores del grupo pueden usar esto.');
      return;
    }
    if (cmd.botAdminRequired && !ctx.isBotAdmin) {
      await ctx.reply('🤖 Necesito ser *administrador* del grupo para hacer eso.');
      return;
    }

    bump('commands');
    await cmd.handler(ctx);
  } catch (err) {
    setError(err.userMessage || err.message || String(err));
    logger(`[handler] Error: ${err.stack || err.message || err}`);
    try {
      if (msg?.key?.remoteJid) {
        await sock.sendMessage(msg.key.remoteJid, {
          text: `❌ Ocurrió un error: ${err.userMessage || 'error inesperado. Revisa la consola del bot.'}`
        }, { quoted: msg });
      }
    } catch { /* sin respuesta */ }
  }
}

module.exports = { handleMessage };
