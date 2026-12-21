'use strict';

const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

/** Extrae solo los dígitos de un JID o número (quita dispositivo y dominio). */
function digits(jid) {
  if (!jid) return '';
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '');
}

/** Normaliza un número de teléfono a JID de WhatsApp. */
function jidFromNumber(number) {
  const d = digits(number);
  if (!d) return null;
  return `${d}@s.whatsapp.net`;
}

/** ¿Es un JID de grupo? */
function isGroupJid(jid) {
  return !!jid && String(jid).endsWith('@g.us');
}

/** Formatea milisegundos a "3h 12m 05s". */
function fmtUptime(ms) {
  let s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60); s %= 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (h > 0) return `${h}h ${pad(m)}m ${pad(s)}s`;
  if (m > 0) return `${m}m ${pad(s)}s`;
  return `${s}s`;
}

/** Extrae URLs http(s) de un texto y limpia puntuación final común. */
function extractUrls(text) {
  if (!text) return [];
  const found = String(text).match(/https?:\/\/[^\s"'<>«»]+/gi) || [];
  return [...new Set(found.map((u) => u.replace(/[)\].,;:!?…"'»]+$/g, '')))];
}

/** Extrae el texto plano / caption de un mensaje de Baileys. */
function extractText(msg) {
  const m = msg?.message;
  if (!m) return '';
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.audioMessage?.caption ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m.templateButtonReplyMessage?.selectedId ||
    ''
  );
}

/** Devuelve el contextInfo (para citas/menciones) de un mensaje. */
function getContextInfo(msg) {
  const m = msg?.message;
  if (!m) return undefined;
  return (
    m.extendedTextMessage?.contextInfo ||
    m.imageMessage?.contextInfo ||
    m.videoMessage?.contextInfo ||
    m.documentMessage?.contextInfo ||
    m.audioMessage?.contextInfo ||
    m.stickerMessage?.contextInfo
  );
}

/** Construye un mensaje "citado" compatible para re-descargar su media. */
function getQuotedMessage(msg) {
  const ctx = getContextInfo(msg);
  if (!ctx?.quotedMessage) return null;
  return {
    key: {
      remoteJid: msg.key?.remoteJid,
      id: ctx.stanzaId,
      participant: ctx.participant,
      fromMe: false
    },
    message: ctx.quotedMessage
  };
}

/** Deshace envoltorios comunes (view-once, efímeros, documento). */
function unwrapMessage(m) {
  let cur = m;
  for (let i = 0; i < 4 && cur; i++) {
    if (cur.viewOnceMessageV2?.message) { cur = cur.viewOnceMessageV2.message; continue; }
    if (cur.viewOnceMessage?.message) { cur = cur.viewOnceMessage.message; continue; }
    if (cur.ephemeralMessage?.message) { cur = cur.ephemeralMessage.message; continue; }
    if (cur.documentWithCaptionMessage?.message) { cur = cur.documentWithCaptionMessage.message; continue; }
    break;
  }
  return cur;
}

/** MIME type aproximado según extensión (para enviar documentos). */
function mimeFromExt(file) {
  const ext = String(file).split('.').pop().toLowerCase();
  const map = {
    mp4: 'video/mp4', mkv: 'video/x-matroska', webm: 'video/webm', mov: 'video/quicktime',
    mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
    pdf: 'application/pdf', zip: 'application/zip'
  };
  return map[ext] || 'application/octet-stream';
}

/** Espera ms milisegundos. */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Acorta un texto a n caracteres. */
function truncate(str, n = 80) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

module.exports = {
  ROOT,
  digits,
  jidFromNumber,
  isGroupJid,
  fmtUptime,
  extractUrls,
  extractText,
  getContextInfo,
  getQuotedMessage,
  unwrapMessage,
  mimeFromExt,
  sleep,
  truncate
};
