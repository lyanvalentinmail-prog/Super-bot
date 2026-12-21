'use strict';

const { fmtUptime } = require('./core/util');

const VERSION = '1.0.0';

const CATEGORY_LABELS = {
  principal: { denji: '❐ PRINCIPAL', neon: '01 · PRINCIPAL', simple: 'PRINCIPAL' },
  descargas: { denji: '⬇️ DESCARGAS', neon: '02 · DESCARGAS', simple: 'DESCARGAS' },
  stickers:  { denji: '🎭 STICKERS',  neon: '03 · STICKERS',  simple: 'STICKERS' },
  puente:    { denji: '🌉 PUENTE',    neon: '04 · PUENTE',    simple: 'PUENTE' },
  grupos:    { denji: '👥 GRUPOS',    neon: '05 · GRUPOS',    simple: 'GRUPOS' },
  utilidades:{ denji: '🛠️ UTILIDADES',neon: '06 · UTILIDADES',simple: 'UTILIDADES' },
  owner:     { denji: '👑 OWNER',     neon: '07 · OWNER',     simple: 'OWNER' }
};

const THEME_ORDER = ['principal', 'descargas', 'stickers', 'puente', 'grupos', 'utilidades', 'owner'];

/** Encabezado por tema. */
function header(theme, name) {
  switch (theme) {
    case 'neon':
      return [
        '▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰',
        '   ✦ ＳＵＰＥＲ  ＢＯＴ ✦',
        `      ${name}`,
        '▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰'
      ].join('\n');
    case 'simple':
      return [
        `========== ${name.toUpperCase()} ==========`
      ].join('\n');
    case 'denji':
    default:
      return [
        '┏━━━━━━━━━━━━━━━━━━━━━━━━━━┓',
        '┃  🪚  S U P E R  B O T  🪚  ┃',
        '┗━━━━━━━━━━━━━━━━━━━━━━━━━━┛'
      ].join('\n');
  }
}

function infoBlock(theme, settings, stats) {
  const uptime = fmtUptime(Date.now() - (stats.startedAt || Date.now()));
  const fields = [
    ['Nombre', settings.botName],
    ['Prefijo', settings.prefix],
    ['Modo', settings.mode === 'privado' ? 'privado 🔒' : 'público 🌍'],
    ['Activo', uptime],
    ['Versión', VERSION],
    ['Comandos', String(stats.commandCount || 0)]
  ];
  if (theme === 'neon') {
    return fields.map(([k, v]) => `» ${k.toLowerCase()} » ${v}`).join('\n');
  }
  if (theme === 'simple') {
    return fields.map(([k, v]) => `${k}: ${v}`).join('\n');
  }
  return fields.map(([k, v]) => `  ✦ ${k.padEnd(9, ' ')}: ${v}`).join('\n');
}

/** Bloque de estado del puente dentro del menú. */
function bridgeBlock(theme, settings) {
  const b = settings.bridge || {};
  const on = !!b.enabled;
  const media = { video: '🎬 video', audio: '🎵 audio', documento: '📄 documento', ambos: '🎬+🎵 ambos' }[b.media] || b.media;
  const src = b.sourceName || b.source || 'sin configurar';
  const dst = b.destinationName || b.destination || 'sin configurar';
  if (theme === 'neon') {
    return on
      ? `» puente » ACTIVADO\n» origen » ${src}\n» destino » ${dst}\n» tipo » ${media}`
      : '» puente » desactivado (usa .puente on)';
  }
  if (theme === 'simple') {
    return on
      ? `Puente: ACTIVADO\nOrigen: ${src}\nDestino: ${dst}\nTipo: ${b.media}`
      : 'Puente: desactivado (usa .puente on)';
  }
  return on
    ? [
        '  🌉 ─── PUENTE: ACTIVADO ───',
        `  📤 Origen : ${src}`,
        `  📥 Destino: ${dst}`,
        `  🎚️ Tipo   : ${media}`,
        `  👤 Solo yo: ${b.ownerOnly ? 'sí' : 'no'}`
      ].join('\n')
    : '  🌉 PUENTE: desactivado  (actívalo con .puente on)';
}

function sectionTitle(theme, label) {
  switch (theme) {
    case 'neon': return `\n『 ${label} 』`;
    case 'simple': return `\n── ${label} ──`;
    default: return `\n${label}`;
  }
}

function commandLine(theme, cmd, prefix) {
  switch (theme) {
    case 'neon': return `  ▸ ${prefix}${cmd.name} — ${cmd.description}`;
    case 'simple': return `  ${prefix}${cmd.name} - ${cmd.description}`;
    default: return `  ‣ ${prefix}${cmd.name} — ${cmd.description}`;
  }
}

const FOOTER = {
  denji: '\n┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄\n› .menu <categoría> — una sección\n› .menu <comando> — ficha de un comando',
  neon: '\n» .menu <categoría> — una sección\n» .menu <comando> — ficha de un comando',
  simple: '\nTip: .menu <categoría> | .menu <comando>'
};

/**
 * Renderiza el menú completo o filtrado.
 * @param {{ settings: object, commands: Array<{name:string, description:string, category:string, usage?:string, aliases?:string[]}>, stats: object, filter?: string }} args
 */
function renderMenu({ settings, commands, stats, filter }) {
  const theme = settings.menuTheme || 'denji';
  const prefix = settings.prefix || '.';
  const commandCount = commands.length;
  const statsForInfo = { ...stats, commandCount };

  const normalized = (filter || '').trim().toLowerCase();

  // ¿Es una categoría? (tiene prioridad sobre comandos con el mismo nombre)
  const categoryKey = THEME_ORDER.find((c) => c === normalized);
  // ¿Es un comando?
  const cmdHit = normalized && !categoryKey
    ? commands.find((c) => c.name === normalized || (c.aliases || []).includes(normalized))
    : null;

  if (cmdHit) {
    const lines = [
      header(theme, settings.botName),
      '',
      `📌 Ficha de .${cmdHit.name}`,
      `  Uso      : ${(cmdHit.usage || `${prefix}${cmdHit.name}`).replace(/\./g, prefix)}`,
      `  Alias    : ${(cmdHit.aliases || []).map((a) => prefix + a).join(', ') || 'ninguno'}`,
      `  Categoría: ${cmdHit.category}`,
      `  Info     : ${cmdHit.description}`,
      FOOTER[theme] || FOOTER.denji
    ];
    return lines.join('\n');
  }

  if (categoryKey) {
    const cmds = commands.filter((c) => c.category === categoryKey);
    const label = (CATEGORY_LABELS[categoryKey] || {})[theme] || categoryKey.toUpperCase();
    const lines = [
      header(theme, settings.botName),
      sectionTitle(theme, label),
      ...cmds.map((c) => commandLine(theme, c, prefix)),
      FOOTER[theme] || FOOTER.denji
    ];
    return lines.join('\n');
  }

  if (normalized) {
    return `❌ No encontré "${normalized}". Usa *${prefix}menu* para ver el listado o *${prefix}menu <categoría|comando>*.`;
  }

  // Menú completo
  const lines = [
    header(theme, settings.botName),
    infoBlock(theme, settings, statsForInfo),
    '',
    bridgeBlock(theme, settings)
  ];
  for (const cat of THEME_ORDER) {
    const cmds = commands.filter((c) => c.category === cat);
    if (!cmds.length) continue;
    const label = (CATEGORY_LABELS[cat] || {})[theme] || cat.toUpperCase();
    lines.push(sectionTitle(theme, label));
    for (const c of cmds) lines.push(commandLine(theme, c, prefix));
  }
  lines.push(FOOTER[theme] || FOOTER.denji);
  return lines.join('\n');
}

module.exports = { renderMenu, THEME_ORDER, CATEGORY_LABELS, VERSION };
