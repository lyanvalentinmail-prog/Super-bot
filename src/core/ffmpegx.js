'use strict';

const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { TMP_DIR, ensureDir } = require('./store');
const { BotError } = require('../config');

const run = (bin, args, timeout = 180000) =>
  new Promise((resolve, reject) => {
    execFile(bin, args, { timeout, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        err.stderr = stderr;
        return reject(err);
      }
      resolve({ stdout, stderr });
    });
  });

async function ensureFfmpeg() {
  try {
    await run('ffmpeg', ['-version'], 10000);
    return true;
  } catch {
    return false;
  }
}

function tmpFile(prefix, ext) {
  ensureDir(TMP_DIR);
  return path.join(TMP_DIR, `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}${ext}`);
}

/** Convierte una imagen/video a WebP 512x512 para sticker. Devuelve la ruta. */
async function toStickerFile(inputPath, { isVideo = false } = {}) {
  const ok = await ensureFfmpeg();
  if (!ok) {
    throw new BotError('ffmpeg no está instalado. En Termux: pkg install ffmpeg (o la opción 6 del panel).');
  }
  const out = tmpFile('sticker', '.webp');
  const vf = isVideo
    ? 'scale=512:512:force_original_aspect_ratio=decrease,fps=15,pad=512:512:(ow-iw)/2:(oh-ih)/2'
    : 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000';
  const args = isVideo
    ? ['-i', inputPath, '-t', '6', '-vf', vf, '-loop', '0', '-c:v', 'libwebp', '-preset', 'default', '-an', '-vsync', '0', out]
    : ['-i', inputPath, '-vframes', '1', '-vf', vf, '-c:v', 'libwebp', '-lossless', '0', '-q:v', '75', out];
  try {
    await run('ffmpeg', args, 120000);
  } catch (err) {
    throw new BotError('No se pudo convertir a sticker (ffmpeg falló).', String(err.stderr || err).slice(-200));
  }
  if (!fs.existsSync(out)) throw new BotError('ffmpeg no produjo el sticker.');
  return out;
}

/** Convierte un sticker WebP a PNG. Devuelve la ruta. */
async function toImageFile(inputPath) {
  const ok = await ensureFfmpeg();
  if (!ok) throw new BotError('ffmpeg no está instalado. En Termux: pkg install ffmpeg.');
  const out = tmpFile('toimg', '.png');
  try {
    await run('ffmpeg', ['-i', inputPath, '-vframes', '1', out], 60000);
  } catch (err) {
    throw new BotError('No se pudo convertir el sticker a imagen.', String(err.stderr || err).slice(-200));
  }
  return out;
}

/** Convierte un video/audio a MP3. Devuelve la ruta. */
async function toMp3File(inputPath) {
  const ok = await ensureFfmpeg();
  if (!ok) throw new BotError('ffmpeg no está instalado. En Termux: pkg install ffmpeg.');
  const out = tmpFile('audio', '.mp3');
  try {
    await run('ffmpeg', ['-i', inputPath, '-vn', '-codec:a', 'libmp3lame', '-q:a', '2', out], 180000);
  } catch (err) {
    throw new BotError('No se pudo extraer el audio.', String(err.stderr || err).slice(-200));
  }
  return out;
}

module.exports = { toStickerFile, toImageFile, toMp3File, ensureFfmpeg, tmpFile };
