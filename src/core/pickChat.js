'use strict';

const { listGroups, getGroup } = require('./groups');
const { isGroupJid, jidFromNumber, digits, truncate } = require('./util');

/**
 * Resuelve la elección del usuario: índice de lista (.grupos), JID,
 * número telefónico o nombre (fuzzy). Compartido por comandos y panel.
 */
function resolveChatPick(input) {
  const raw = String(input || '').trim();
  const groups = listGroups();
  if (!raw) return { error: 'Vacío.' };

  // Índice numérico de la lista de .grupos
  if (/^\d{1,3}$/.test(raw)) {
    const idx = parseInt(raw, 10) - 1;
    if (groups[idx]) return { jid: groups[idx].id, name: groups[idx].subject };
    if (groups.length) {
      return { error: `Ese número no existe. Hay ${groups.length} grupo(s) en la lista (.grupos).` };
    }
  }
  // JID directo
  if (raw.includes('@')) {
    if (isGroupJid(raw) || raw.endsWith('@s.whatsapp.net') || raw.endsWith('@lid')) {
      const g = getGroup(raw);
      return { jid: raw, name: g?.subject || raw };
    }
    return { error: 'JID inválido. Debe terminar en @g.us o @s.whatsapp.net' };
  }
  // Número de teléfono (con o sin +)
  const d = digits(raw);
  if (d.length >= 8 && d.length <= 15) {
    return { jid: jidFromNumber(d), name: `+${d}` };
  }
  // Fuzzy por nombre de grupo
  const needle = raw.toLowerCase();
  const hits = groups.filter((g) => (g.subject || '').toLowerCase().includes(needle));
  if (hits.length === 1) return { jid: hits[0].id, name: hits[0].subject };
  if (hits.length > 1) {
    return { error: `Varios grupos coinciden con "${raw}":\n${hits.slice(0, 8).map((g, i) => `  ${i + 1}. ${g.subject}`).join('\n')}\nRefina el nombre o usa el número de la lista (.grupos).` };
  }
  return { error: `No encontré "${raw}". Usa *.grupos* para ver la lista numerada (o el número de teléfono con código de país para un chat privado).` };
}

/** Texto de la lista numerada de grupos. */
function formatGroupsList() {
  const groups = listGroups();
  if (!groups.length) {
    return '📭 Aún no conozco ningún grupo. Inicia el bot al menos una vez (opción 1 del panel) para que detecte tus grupos, o escribe el número/JID manualmente.';
  }
  const lines = ['👥 *Grupos detectados por el bot*', ''];
  groups.slice(0, 60).forEach((g, i) => {
    lines.push(`*${i + 1}.* ${truncate(g.subject || g.id, 50)}${g.size ? ` (${g.size})` : ''}`);
  });
  lines.push('', `Total: ${groups.length} grupo(s).`, 'Usa el número con *.setfuente* / *.setdestino*, o un número de teléfono para un chat privado.');
  return lines.join('\n');
}

module.exports = { resolveChatPick, formatGroupsList };
