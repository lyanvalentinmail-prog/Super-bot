'use strict';

const { downloadMedia, cleanupFile } = require('../core/downloader');
const { toMp3File } = require('../core/ffmpegx');
const { sendDownloaded } = require('./downloadSend');
const { extractUrls } = require('../core/util');
const { detectPlatform } = require('../core/urls');
const { bump, setError } = require('../core/stats');
const { buildYouTubeMeta, uploadVideo, isConfigured: isYouTubeConfigured } = require('../core/youtube');

const AUDIO_EXTS = ['mp3', 'm4a', 'ogg', 'opus', 'wav', 'flac', 'aac'];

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
  const waDest = b.destination || null;              // destino WhatsApp (opcional)
  const yt = settings.youtube || {};
  const ytOn = !!yt.enabled;                          // subida a YouTube (opcional)
  if (!b.enabled || !b.source) return false;
  if (!waDest && !ytOn) return false;                 // sin ningún destino configurado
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
      const requestedMedia = b.media || 'video';
      // Si YouTube está activado necesitamos el archivo de VIDEO sí o sí,
      // aunque WhatsApp reciba solo audio/documento.
      const dlMedia = ytOn && requestedMedia === 'audio' ? 'video' : requestedMedia;
      res = await downloadMedia(url, {
        media: dlMedia === 'ambos' ? 'video' : dlMedia,
        maxMB: settings.maxDownloadMB,
        logger: ctx.logger
      });
      res.sourceUrl = url;

      const caption = renderCaption(b.caption, {
        title: res.title,
        url,
        platform: platform.name
      });

      // ── Destino 1: WhatsApp (opcional) ──────────────────────────────
      const media = requestedMedia;
      if (waDest) {
        const ext = (res.fileName.split('.').pop() || '').toLowerCase();
        const isAudioOnly = AUDIO_EXTS.includes(ext);
        if (media === 'audio' && !isAudioOnly) {
          // Se descargó video (porque YouTube lo necesita); extraer MP3 para WhatsApp
          try {
            const mp3 = await toMp3File(res.file);
            await ctx.sock.sendMessage(waDest, {
              audio: { url: mp3 },
              mimetype: 'audio/mpeg',
              ptt: false
            });
            cleanupFile(mp3);
          } catch (e) {
            ctx.logger(`[bridge] audio no extraído: ${e.message || e}`);
            await ctx.sock.sendMessage(chat, {
              text: '⚠️ No pude extraer el audio (¿ffmpeg instalado?). El video igual se subió a YouTube si estaba activado.'
            }, { quoted: ctx.msg }).catch(() => {});
          }
        } else if (media === 'ambos') {
          if (isAudioOnly) {
            // Link de solo audio: se envía una única vez como audio
            await sendDownloaded(ctx, { to: waDest, res, media: 'audio', caption: undefined });
          } else {
            await sendDownloaded(ctx, { to: waDest, res, media: 'video', caption });
            try {
              const mp3 = await toMp3File(res.file);
              await ctx.sock.sendMessage(waDest, {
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
          await sendDownloaded(ctx, { to: waDest, res, media, caption });
        }
      }

      // ── Destino 2: YouTube (opcional) ───────────────────────────────
      const extForYt = (res.fileName.split('.').pop() || '').toLowerCase();
      const isAudioOnly = AUDIO_EXTS.includes(extForYt);
      if (ytOn) {
        if (isAudioOnly) {
          await ctx.sock.sendMessage(chat, {
            text: '📺 Ese link es de solo audio; YouTube requiere video, así que no se sube.'
          }, { quoted: ctx.msg }).catch(() => {});
        } else if (!isYouTubeConfigured()) {
          await ctx.sock.sendMessage(chat, {
            text: '📺 YouTube está activado pero no está vinculado. Ejecuta en Termux: *npm run ytauth* y luego *.yt on*'
          }, { quoted: ctx.msg }).catch(() => {});
        } else {
          try {
            const meta = buildYouTubeMeta(yt, {
              title: res.title,
              url,
              platform: platform.name
            });
            ctx.logger(`[bridge] Subiendo a YouTube: "${meta.title}" (${meta.privacyStatus})…`);
            const up = await uploadVideo(res.file, meta);
            bump('youtubeUploads');
            await ctx.sock.sendMessage(chat, {
              text: `📺 ¡Subido a YouTube! ${up.link}`
            }, { quoted: ctx.msg }).catch(() => {});
            ctx.logger(`[bridge] YouTube: ${up.link}`);
          } catch (e) {
            setError(e.userMessage || e.message);
            ctx.logger(`[bridge] YouTube falló: ${e.message}`);
            await ctx.sock.sendMessage(chat, {
              text: `⚠️ La subida a YouTube falló (el reenvío por WhatsApp no se ve afectado):\n${e.userMessage || e.message}`
            }, { quoted: ctx.msg }).catch(() => {});
          }
        }
      }

      bump('forwarded');
      await ctx.react('✅');
      ctx.logger(`[bridge] Listo (${waDest ? `WA:${waDest}` : ''}${waDest && ytOn ? ' + ' : ''}${ytOn ? 'YouTube' : ''}): ${url}`);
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
