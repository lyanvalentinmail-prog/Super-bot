'use strict';

const { readJson, writeJson } = require('./store');

const FILE = 'groups.json';

/** Estructura: [{ id, subject, size, welcome, antilink, customWelcome }] */
function listGroups() {
  const list = readJson(FILE, []);
  return Array.isArray(list) ? list : [];
}

function getGroup(id) {
  return listGroups().find((g) => g.id === id) || null;
}

function getGroupSettings(id) {
  const g = getGroup(id);
  return {
    welcome: !!g?.welcome,
    antilink: !!g?.antilink,
    customWelcome: g?.customWelcome || null
  };
}

/** Inserta o actualiza datos "de caché" (nombre, tamaño) sin tocar ajustes del usuario. */
function upsertGroup(id, patch) {
  if (!id) return;
  const list = listGroups();
  const i = list.findIndex((g) => g.id === id);
  if (i >= 0) {
    const prev = list[i];
    list[i] = {
      ...prev,
      subject: patch.subject ?? prev.subject ?? id,
      size: patch.size ?? prev.size ?? 0
    };
  } else {
    list.push({
      id,
      subject: patch.subject ?? id,
      size: patch.size ?? 0,
      welcome: false,
      antilink: false,
      customWelcome: null
    });
  }
  writeJson(FILE, list);
}

/** Actualiza ajustes elegidos por el usuario (welcome / antilink / customWelcome). */
function patchGroupSettings(id, patch, fallbackSubject) {
  const list = listGroups();
  const i = list.findIndex((g) => g.id === id);
  if (i >= 0) {
    list[i] = { ...list[i], ...patch };
  } else {
    list.push({
      id,
      subject: fallbackSubject || id,
      size: 0,
      welcome: false,
      antilink: false,
      customWelcome: null,
      ...patch
    });
  }
  writeJson(FILE, list);
  return getGroupSettings(id);
}

/** Registra todos los grupos del bot a partir de groupFetchAllParticipating(). */
function registerAll(participating) {
  const entries = Object.values(participating || {});
  for (const meta of entries) {
    if (meta?.id) upsertGroup(meta.id, { subject: meta.subject, size: meta.participants?.length });
  }
  return listGroups();
}

module.exports = { listGroups, getGroup, getGroupSettings, upsertGroup, patchGroupSettings, registerAll };
