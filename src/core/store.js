'use strict';

const fs = require('fs');
const path = require('path');
const { ROOT } = require('./util');

const DATA_DIR = path.join(ROOT, 'data');
const TMP_DIR = path.join(ROOT, 'tmp');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function dataPath(name) {
  ensureDir(DATA_DIR);
  return path.join(DATA_DIR, name);
}

/** Lee un JSON; si no existe o está corrupto devuelve `fallback`. */
function readJson(name, fallback) {
  try {
    const file = dataPath(name);
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[store] No se pudo leer data/${name}: ${err.message}`);
    return fallback;
  }
}

/** Escribe un JSON de forma atómica (tmp + rename). */
function writeJson(name, data) {
  ensureDir(DATA_DIR);
  const file = dataPath(name);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

/** Limpia el directorio tmp/ (borra archivos de descarga viejos). */
function cleanTmp() {
  ensureDir(TMP_DIR);
  let removed = 0;
  for (const f of fs.readdirSync(TMP_DIR)) {
    if (f === '.gitkeep') continue;
    try { fs.unlinkSync(path.join(TMP_DIR, f)); removed++; } catch { /* archivo en uso */ }
  }
  return removed;
}

module.exports = { DATA_DIR, TMP_DIR, dataPath, readJson, writeJson, cleanTmp, ensureDir };
