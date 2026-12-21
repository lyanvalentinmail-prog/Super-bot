'use strict';

/** Registro central de comandos. */

const groups = [
  require('./main'),
  require('./downloads'),
  require('./stickers'),
  require('./bridge'),
  require('./youtube'),
  require('./groups'),
  require('./utils'),
  require('./owner')
];

const all = groups.flat();

// Índice nombre -> comando (incluyendo alias)
const byName = new Map();
for (const cmd of all) {
  byName.set(cmd.name, cmd);
  for (const alias of cmd.aliases || []) {
    byName.set(alias, cmd);
  }
}

/** Busca un comando por nombre o alias (minúsculas). */
function findCommand(name) {
  if (!name) return null;
  return byName.get(String(name).toLowerCase()) || null;
}

/** Lista pública para el menú (sin duplicados por alias). */
function listCommands() {
  return all.map((c) => ({
    name: c.name,
    aliases: c.aliases || [],
    category: c.category,
    description: c.description,
    usage: c.usage || `.${c.name}`
  }));
}

function countCommands() {
  return all.length;
}

module.exports = { findCommand, listCommands, countCommands };
