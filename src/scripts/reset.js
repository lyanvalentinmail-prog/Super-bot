'use strict';

/**
 * npm run reset — elimina datos locales del bot (tmp + datos + ajustes + sesiones).
 * Uso: node src/scripts/reset.js [--yes]
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const ROOT = path.join(__dirname, '..', '..');
const yes = process.argv.includes('--yes');

function rmDirContents(dir) {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (f === '.gitkeep') continue;
    fs.rmSync(path.join(dir, f), { recursive: true, force: true });
    n++;
  }
  return n;
}

async function run() {
  if (!yes) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise((res) =>
      rl.question('⚠️ Esto borrará tmp/, data/ y TODAS las sesiones (tendrás que vincular de nuevo). ¿Continuar? (si/no): ', res)
    );
    rl.close();
    if (!/^(si|sí|s|yes|y)$/i.test(String(answer).trim())) {
      console.log('Cancelado.');
      process.exit(0);
    }
  }
  let n = 0;
  n += rmDirContents(path.join(ROOT, 'tmp'));
  n += rmDirContents(path.join(ROOT, 'sessions'));
  n += rmDirContents(path.join(ROOT, 'data'));
  console.log(`🗑️ Listo: ${n} elementos eliminados. El bot vuelve a su estado de fábrica.`);
}

run().catch((err) => {
  console.error('Error en reset:', err);
  process.exit(1);
});
