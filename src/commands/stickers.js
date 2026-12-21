'use strict';

const path = require('path');
const { downloadMessageToFile, findMediaMessage } = require('../core/media');
const { toStickerFile, toImageFile, toMp3File, tmpFile } = require('../core/ffmpegx');
const { cleanupFile } = require('../core/downloader');

const stickers = [
  {
    name: 'sticker',
    aliases: ['s', 'wm'],
    category: 'stickers',
    description: 'Convierte una imagen o video (máx. 6s) en sticker',
    usage: '.sticker (responde a una imagen/video)',
    async handler(ctx) {
      const target = findMediaMessage(ctx.msg);
      const input = await downloadMessageToFile(target);
      const isVideo = !!(target.message?.videoMessage || target.message?.gifMessage);
      let out;
      try {
        out = await toStickerFile(input, { isVideo });
        await ctx.sock.sendMessage(ctx.chat, { sticker: { url: out } }, { quoted: ctx.msg });
      } finally {
        cleanupFile(input);
        cleanupFile(out);
      }
    }
  },
  {
    name: 'toimg',
    aliases: ['stickertoimg', 'img'],
    category: 'stickers',
    description: 'Convierte un sticker en imagen PNG',
    usage: '.toimg (responde a un sticker)',
    async handler(ctx) {
      const target = findMediaMessage(ctx.msg);
      const input = await downloadMessageToFile(target);
      let out;
      try {
        out = await toImageFile(input);
        await ctx.sock.sendMessage(ctx.chat, { image: { url: out }, caption: '🖼️ Aquí tienes la imagen' }, { quoted: ctx.msg });
      } finally {
        cleanupFile(input);
        cleanupFile(out);
      }
    }
  },
  {
    name: 'toaudio',
    aliases: ['tomp3', 'audio'],
    category: 'stickers',
    description: 'Extrae el audio de un video respondido (MP3)',
    usage: '.toaudio (responde a un video/audio)',
    async handler(ctx) {
      const target = findMediaMessage(ctx.msg);
      const input = await downloadMessageToFile(target);
      let out;
      try {
        out = await toMp3File(input);
        await ctx.sock.sendMessage(ctx.chat, { audio: { url: out }, mimetype: 'audio/mpeg', ptt: false }, { quoted: ctx.msg });
      } finally {
        cleanupFile(input);
        cleanupFile(out);
      }
    }
  }
];

module.exports = stickers;
