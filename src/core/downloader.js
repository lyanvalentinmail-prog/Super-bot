'use strict';

const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { TMP_DIR, ensureDir } = require('./store');
const { BotError } = require('../config');
const { detectPlatform } = require('./urls');

const isYtDlpMissing = (err) =>
  err && (err.code === 'ENOENT' || /not found|no such file|is not recognized/i.test(String(err.message) + String(err.stderr || '')));

/** Comprueba si un binario existe (yt-dlp / ffmpeg). */
function checkBinary(bin, args = ['--version']) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: 15000 }, (err, stdout) => {
      resolve(!err ? String(stdout).trim().split('\n')[0] : null);
    });
  });
}

const ytDlpVersion = () => checkBinary('yt-dlp', ['--version']);
const ffmpegVersion = () => checkBinary('ffmpeg', ['-version']);

/** ¿El argumento es una URL o una búsqueda? Si no es URL, usa ytsearch1:. */
function toYtDlpTarget(input) {
  const s = String(input || '').trim();
  if (/^https?:\/\//i.test(s)) return s;
  return `ytsearch1:${s}`;
}

/** Obtiene metadatos (título, duración) sin descargar. Best-effort. */
function fetchMetadata(target, timeoutMs = 25000) {
  return new Promise((resolve) => {
    execFile(
      'yt-dlp',
      ['--dump-single-json', '--no-playlist', '--no-warnings', '--socket-timeout', '15', toYtDlpTarget(target)],
      { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => {
        if (err) return resolve({ title: null, duration: null, uploader: null });
        try {
          const j = JSON.parse(stdout);
          const entry = Array.isArray(j.entries) ? j.entries[0] : j;
          resolve({
            title: entry?.title || null,
            duration: entry?.duration || null,
            uploader: entry?.uploader || entry?.channel || entry?.uploader_id || null,
            id: entry?.id || null
          });
        } catch {
          resolve({ title: null, duration: null, uploader: null });
        }
      }
    );
  });
}

/** Traduce errores conocidos de yt-dlp a mensajes claros en español. */
function friendlyYtDlpError(err) {
  const raw = String(err?.stderr || err?.message || err || '');
  const tail = raw.trim().split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 300);
  if (/unsupported url/i.test(raw)) return 'URL no soportada o link inválido.';
  if (/private video/i.test(raw)) return 'El video es privado.';
  if (/sign in|login|cookies/i.test(raw)) return 'La plataforma exige inicio de sesión (contenido restringido o privado).';
  if (/max-filesize|larger than/i.test(raw)) return 'El archivo supera el límite de tamaño configurado (maxDownloadMB).';
  if (/is not available|unavailable/i.test(raw)) return 'El contenido no está disponible (borrado o región bloqueada).';
  if (/timed out|timeout/i.test(raw)) return 'Tiempo de espera agotado. Revisa tu conexión.';
  if (/unable to extract|no video formats/i.test(raw)) return 'No se pudieron extraer formatos del link. Si Instagram falla, el post puede ser privado.';
  if (/http error 4(0[134]|29)/i.test(raw)) return 'La plataforma rechazó la descarga (límite de peticiones o link inválido).';
  return tail ? `No se pudo descargar: ${tail}` : 'No se pudo descargar el contenido.';
}

/**
 * Descarga un video/audio con yt-dlp.
 * @param {string} target  URL o texto de búsqueda
 * @param {{ media?: 'video'|'audio'|'documento', maxMB?: number, logger?: (s:string)=>void }} opts
 * @returns {Promise<{file:string, fileName:string, title:string|null, duration:number|null, platform:{id:string,name:string}|null, sizeMB:number}>}
 */
async function downloadMedia(target, opts = {}) {
  const media = opts.media || 'video';
  const maxMB = Number(opts.maxMB || 60);
  ensureDir(TMP_DIR);

  const ytdlp = await ytDlpVersion();
  if (!ytdlp) {
    throw new BotError('yt-dlp no está instalado. En Termux ejecuta: pkg install python && pip install -U yt-dlp  (o usa la opción 6 del panel: Instalar dependencias).');
  }
  const hasFfmpeg = !!(await ffmpegVersion());

  const platform = detectPlatform(toYtDlpTarget(target));
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const outTpl = path.join(TMP_DIR, `sb_${stamp}.%(ext)s`);

  const args = [
    '--no-playlist',
    '--no-warnings',
    '--restrict-filenames',
    '--no-colors',
    '--socket-timeout', '30',
    '--max-filesize', `${maxMB}M`,
    '-o', outTpl
  ];

  if (media === 'audio') {
    if (hasFfmpeg) {
      args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0');
    } else {
      args.push('-f', 'bestaudio/best');
    }
  } else {
    // video / documento: mejor hasta 720p, mp4 si hay ffmpeg para mezclar
    if (hasFfmpeg) {
      args.push('-f', 'bv*[height<=720]+ba/b[height<=720]/best[height<=720]/best', '--merge-output-format', 'mp4');
    } else {
      args.push('-f', 'best[ext=mp4][height<=720]/best[height<=720]/best');
    }
  }
  args.push(toYtDlpTarget(target));

  opts.logger?.(`[dl] yt-dlp ${media} → ${String(toYtDlpTarget(target)).slice(0, 120)}`);

  await new Promise((resolve, reject) => {
    execFile('yt-dlp', args, { timeout: 300000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        if (isYtDlpMissing(err)) return reject(new BotError('yt-dlp no está instalado o no está en el PATH.'));
        err.stderr = stderr;
        return reject(new BotError(friendlyYtDlpError(err), err.killed ? 'timeout' : null));
      }
      resolve();
    });
  });

  // Localizar el archivo producido
  const produced = fs.readdirSync(TMP_DIR).filter((f) => f.startsWith(`sb_${stamp}.`));
  if (!produced.length) {
    throw new BotError('La descarga terminó pero no se encontró el archivo. Puede que supere el límite de tamaño.');
  }
  const file = path.join(TMP_DIR, produced[0]);
  const stat = fs.statSync(file);
  const sizeMB = stat.size / (1024 * 1024);
  if (sizeMB > maxMB * 1.15) {
    try { fs.unlinkSync(file); } catch { /* nada */ }
    throw new BotError(`El archivo (${sizeMB.toFixed(1)} MB) supera el límite de ${maxMB} MB.`);
  }

  const meta = await fetchMetadata(toYtDlpTarget(target)).catch(() => ({ title: null, duration: null }));

  return {
    file,
    fileName: produced[0],
    title: meta.title,
    duration: meta.duration,
    uploader: meta.uploader || null,
    platform,
    sizeMB
  };
}

/** Borra un archivo temporal ignorando errores. */
function cleanupFile(file) {
  if (!file) return;
  try { fs.unlinkSync(file); } catch { /* en uso o ya borrado */ }
}

module.exports = { downloadMedia, fetchMetadata, ytDlpVersion, ffmpegVersion, cleanupFile, toYtDlpTarget };
