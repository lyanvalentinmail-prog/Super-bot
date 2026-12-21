'use strict';

const { downloadMedia, cleanupFile } = require('../core/downloader');
const { toMp3File } = require('../core/ffmpegx');
const { sendDownloaded } = require('./downloadSend');
const { extractUrls } = require('../core/util');
const { detectPlatform } = require('../core/urls');
const { bump, setError } = require('../core/stats');

// De-duplicación en memoria: no reenviar el mismo link dos veces en 2 minutos
const recent = new Map();
const DEDUPE_TTL = 2 * 60 * 1000;
function seenRecently(url) {
  const now = Date.now();
  for (const [k, t] of recent) if (now - t > DEDUPE_TTL) recent.delete(k);
  return recent.has(url);
}
function markSeen(url) {
  recent.set(url, Date.now());
}

/** Rellena el caption: {title} {url} {platform}. 'off'/vacío → undefined. */
function renderCaption(template, { title, url, platform }) {
  if (!template || template.toLowerCase() === 'off') return undefined;
  return String(template)
    .replace(/\{title\}/g, title || 'Video')
    .replace(/\{url\}/g, url)
    .replace(/\{platform\}/g, platform || '')
    .slice(0, 1000);
}

/**
 * Lógica del PUENTE: detecta links soportados en el chat origen,
 * descarga sin marca de agua y reenvía al chat destino.
 * @returns {Promise<boolean>} true si manejó el mensaje (aunque haya fallado la descarga)
 */
async function handleBridge(ctx) {
  const { settings, chat, text } = ctx;
  const b = settings.bridge || {};
  if (!b.enabled || !b.source || !b.destination) return false;
  if (chat !== b.source) return false;
  if (b.ownerOnly && !ctx.isOwner) return false;

  const urls = extractUrls(text);
  if (!urls.length) return false;
  const targets = urls
    .map((u) => ({ url: u, platform: detectPlatform(u) }))
    .filter((t) => t.platform);
  if (!targets.length) return false;

  const status = await ctx.sock.sendMessage(chat, {
    text: targets.length > 1
      ? `⬇️ Encontré ${targets.length} links. Descargando sin marca de agua…`
      : '⬇️ Encontré un link. Descargando sin marca de agua…'
  }, { quoted: ctx.msg }).catch(() => null);

  for (const { url, platform } of targets) {
    if (seenRecently(url)) continue;
    markSeen(url);
    let res = null;
    try {
      const media = b.media || 'video';
      res = await downloadMedia(url, {
        media: media === 'ambos' ? 'video' : media,
        maxMB: settings.maxDownloadMB,
        logger: ctx.logger
      });
      res.sourceUrl = url;

      const caption = renderCaption(b.caption, {
        title: res.title,
        url,
        platform: platform.name
      });

      if (media === 'ambos') {
        const ext = (res.fileName.split('.').pop() || '').toLowerCase();
        const isAudioOnly = ['mp3', 'm4a', 'ogg', 'opus', 'wav', 'flac', 'aac'].includes(ext);
        if (isAudioOnly) {
          // Link de solo audio: se envía una única vez como audio
          await sendDownloaded(ctx, { to: b.destination, res, media: 'audio', caption: undefined });
        } else {
          await sendDownloaded(ctx, { to: b.destination, res, media: 'video', caption });
          try {
            const mp3 = await toMp3File(res.file);
            await ctx.sock.sendMessage(b.destination, {
              audio: { url: mp3 },
              mimetype: 'audio/mpeg',
              ptt: false
            });
            cleanupFile(mp3);
          } catch (e) {
            ctx.logger(`[bridge] audio no extraído: ${e.message || e}`);
            await ctx.sock.sendMessage(chat, {
              text: '⚠️ El video se reenvió, pero no pude extraer el audio (¿ffmpeg instalado?).'
            }, { quoted: ctx.msg }).catch(() => {});
          }
        }
      } else {
        await sendDownloaded(ctx, { to: b.destination, res, media, caption });
      }

      bump('forwarded');
      await ctx.react('✅');
      ctx.logger(`[bridge] Reenviado a ${b.destination}: ${url}`);
    } catch (err) {
      setError(err.userMessage || err.message);
      ctx.logger(`[bridge] Error con ${url}: ${err.message}`);
      await ctx.sock.sendMessage(chat, {
        text: `❌ No pude reenviar este link.\n${err.userMessage || 'Error desconocido.'}`
      }, { quoted: ctx.msg }).catch(() => {});
    } finally {
      cleanupFile(res?.file);
    }
  }

  if (status?.key) {
    await ctx.sock.sendMessage(chat, { delete: status.key }).catch(() => {});
  }
  return true;
}

module.exports = { handleBridge, renderCaption };
