'use strict';

const { downloadMedia, cleanupFile } = require('../core/downloader');
const { sendDownloaded } = require('../features/downloadSend');
const { truncate } = require('../core/util');

/** Flujo compartido: muestra estado, descarga y envía, limpiando al final. */
async function downloadFlow(ctx, media, usageHint) {
  const query = ctx.text.trim();
  if (!query) {
    await ctx.reply(`✳️ Uso: *${ctx.settings.prefix}${ctx.command}* ${usageHint}`);
    return;
  }
  const status = await ctx.sock.sendMessage(
    ctx.chat,
    { text: media === 'audio' ? '🎵 Descargando audio…' : '⬇️ Descargando video…' },
    { quoted: ctx.msg }
  );
  try {
    const res = await downloadMedia(query, { media, maxMB: ctx.settings.maxDownloadMB, logger: ctx.logger });
    const emoji = media === 'audio' ? '🎵' : '🎬';
    await sendDownloaded(ctx, {
      to: ctx.chat,
      res,
      media,
      caption: `${emoji} *${truncate(res.title || 'Descarga', 180)}*`
    });
    cleanupFile(res.file);
    try { await ctx.sock.sendMessage(ctx.chat, { delete: status.key }); } catch { /* sin permisos de borrado */ }
  } catch (err) {
    cleanupFile();
    try { await ctx.sock.sendMessage(ctx.chat, { delete: status.key }); } catch { /* noop */ }
    await ctx.reply(`❌ ${err.userMessage || err.message || 'No se pudo descargar.'}`);
  }
}

const downloads = [
  {
    name: 'play',
    aliases: ['playaudio', 'song', 'cancion'],
    category: 'descargas',
    description: 'Descarga el audio de un video/búsqueda de YouTube (MP3)',
    usage: '.play <búsqueda o link>',
    handler: (ctx) => downloadFlow(ctx, 'audio', '<búsqueda o link>')
  },
  {
    name: 'playvid',
    aliases: ['playvideo', 'ytvid'],
    category: 'descargas',
    description: 'Descarga el video de una búsqueda o link de YouTube',
    usage: '.playvid <búsqueda o link>',
    handler: (ctx) => downloadFlow(ctx, 'video', '<búsqueda o link>')
  },
  {
    name: 'ytmp3',
    aliases: ['yt-audio', 'ytaudio'],
    category: 'descargas',
    description: 'Descarga un link de YouTube como MP3',
    usage: '.ytmp3 <link>',
    handler: (ctx) => downloadFlow(ctx, 'audio', '<link de YouTube>')
  },
  {
    name: 'ytmp4',
    aliases: ['yt-video', 'ytvideo'],
    category: 'descargas',
    description: 'Descarga un link de YouTube como MP4',
    usage: '.ytmp4 <link>',
    handler: (ctx) => downloadFlow(ctx, 'video', '<link de YouTube>')
  },
  {
    name: 'tiktok',
    aliases: ['tt', 'tiktokdl', 'ttdl'],
    category: 'descargas',
    description: 'Descarga videos de TikTok SIN marca de agua',
    usage: '.tiktok <link>',
    handler: (ctx) => downloadFlow(ctx, 'video', '<link de TikTok>')
  },
  {
    name: 'ig',
    aliases: ['instagram', 'reel', 'igdl'],
    category: 'descargas',
    description: 'Descarga videos/reels de Instagram',
    usage: '.ig <link>',
    handler: (ctx) => downloadFlow(ctx, 'video', '<link de Instagram>')
  },
  {
    name: 'pinterest',
    aliases: ['pin', 'pindl'],
    category: 'descargas',
    description: 'Descarga videos e imágenes de Pinterest',
    usage: '.pinterest <link>',
    handler: (ctx) => downloadFlow(ctx, 'video', '<link de Pinterest>')
  },
  {
    name: 'facebook',
    aliases: ['fb', 'fbdl'],
    category: 'descargas',
    description: 'Descarga videos de Facebook (fb.watch incluido)',
    usage: '.facebook <link>',
    handler: (ctx) => downloadFlow(ctx, 'video', '<link de Facebook>')
  },
  {
    name: 'twitter',
    aliases: ['x', 'twitterdl', 'xdl'],
    category: 'descargas',
    description: 'Descarga videos de Twitter/X',
    usage: '.twitter <link>',
    handler: (ctx) => downloadFlow(ctx, 'video', '<link de Twitter/X>')
  },
  {
    name: 'soundcloud',
    aliases: ['sc', 'scloud'],
    category: 'descargas',
    description: 'Descarga audio de SoundCloud',
    usage: '.soundcloud <link>',
    handler: (ctx) => downloadFlow(ctx, 'audio', '<link de SoundCloud>')
  },
  {
    name: 'spotify',
    aliases: ['sp', 'spotifydl'],
    category: 'descargas',
    description: 'Busca una canción y la descarga en MP3 (vía YouTube)',
    usage: '.spotify <canción - artista>',
    handler: (ctx) => downloadFlow(ctx, 'audio', '<canción - artista>')
  }
];

module.exports = downloads;
