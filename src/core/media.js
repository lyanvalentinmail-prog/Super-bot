'use strict';

const path = require('path');
const fs = require('fs');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { unwrapMessage, ROOT } = require('./util');
const { ensureDir } = require('./store');
const { BotError } = require('../config');

const EXT_BY_TYPE = { image: '.jpg', video: '.mp4', audio: '.ogg', document: '', sticker: '.webp' };

/**
 * Descarga la media de un mensaje (o del mensaje citado) a un buffer.
 * Devuelve { buffer, type, mimetype, fileName }.
 */
async function downloadMessageMedia(msg, preferredType = null) {
  const raw = unwrapMessage(msg?.message);
  if (!raw) throw new BotError('No encontré media en ese mensaje.');

  const candidates = [
    ['image', raw.imageMessage],
    ['video', raw.videoMessage],
    ['audio', raw.audioMessage],
    ['document', raw.documentMessage],
    ['sticker', raw.stickerMessage]
  ].filter(([, m]) => !!m);

  if (!candidates.length) throw new BotError('Ese mensaje no contiene imagen, video, audio, documento o sticker.');

  let picked = candidates[0];
  if (preferredType) {
    const found = candidates.find(([t]) => t === preferredType);
    if (found) picked = found;
  }
  const [type, mediaMsg] = picked;

  const stream = await downloadContentFromMessage(mediaMsg, type);
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const buffer = Buffer.concat(chunks);
  if (!buffer.length) throw new BotError('No se pudo descargar la media (buffer vacío).');

  return {
    buffer,
    type,
    mimetype: mediaMsg.mimetype || null,
    fileName: mediaMsg.fileName || null
  };
}

/** Descarga la media de un mensaje directamente a un archivo temporal. */
async function downloadMessageToFile(msg, destPath) {
  const { buffer, type, fileName } = await downloadMessageMedia(msg);
  let file = destPath;
  if (!file) {
    ensureDir(path.join(ROOT, 'tmp'));
    const ext = (fileName && path.extname(fileName)) || EXT_BY_TYPE[type] || '.bin';
    file = path.join(ROOT, 'tmp', `media_${Date.now().toString(36)}${ext}`);
  }
  fs.writeFileSync(file, buffer);
  return file;
}

/** Obtiene el mensaje citado (o el propio) con media. */
function findMediaMessage(msg) {
  const { getQuotedMessage } = require('./util');
  const quoted = getQuotedMessage(msg);
  if (quoted && unwrapMessage(quoted.message)) {
    const m = unwrapMessage(quoted.message);
    if (m && (m.imageMessage || m.videoMessage || m.audioMessage || m.documentMessage || m.stickerMessage)) {
      return quoted;
    }
  }
  return msg;
}

module.exports = { downloadMessageMedia, downloadMessageToFile, findMediaMessage };
