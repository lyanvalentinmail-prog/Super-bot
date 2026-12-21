'use strict';

const { mimeFromExt, truncate } = require('../core/util');

/**
 * Envía a un chat el resultado de downloadMedia().
 * @param {{ sock: object, logger?: (s:string)=>void }} ctx
 * @param {{ to: string, res: object, media: 'video'|'audio'|'documento'|'ambos', caption?: string|null }} args
 */
async function sendDownloaded(ctx, { to, res, media, caption }) {
  const { sock } = ctx;
  const file = res.file;
  const ext = (res.fileName.split('.').pop() || '').toLowerCase();
  const isVideoExt = ['mp4', 'mkv', 'webm', 'mov', 'avi'].includes(ext);
  const isAudioExt = ['mp3', 'm4a', 'ogg', 'opus', 'wav', 'flac', 'aac'].includes(ext);
  const title = truncate(res.title || 'Media', 200);
  const documentName = truncate(res.title || res.fileName || 'archivo', 80).replace(/[\\/:*?"<>|]/g, '_') + '.' + (ext || 'bin');

  if (caption === undefined) caption = `🎬 *${title}*\n🔗 ${res.sourceUrl || ''}`.trim();

  const withCaption = caption ? { caption } : {};

  if (media === 'documento') {
    await sock.sendMessage(to, { document: { url: file }, mimetype: mimeFromExt(file), fileName: documentName, ...withCaption });
    return;
  }
  if (media === 'audio') {
    // Los mensajes de audio no llevan caption
    await sock.sendMessage(to, { audio: { url: file }, mimetype: mimeFromExt(file).startsWith('audio') ? mimeFromExt(file) : 'audio/mpeg', fileName: documentName, ptt: false });
    return;
  }

  // video o ambos: si es extensión de audio, mandarlo como audio (sin caption); si no, como video
  if (isAudioExt && !isVideoExt) {
    await sock.sendMessage(to, { audio: { url: file }, mimetype: mimeFromExt(file), fileName: documentName, ptt: false });
    return;
  }
  await sock.sendMessage(to, { video: { url: file }, mimetype: mimeFromExt(file).startsWith('video') ? mimeFromExt(file) : 'video/mp4', ...withCaption });
}

module.exports = { sendDownloaded };
