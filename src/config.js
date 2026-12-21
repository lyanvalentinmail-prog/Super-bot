'use strict';

const { readJson, writeJson } = require('./core/store');
const { digits } = require('./core/util');

const SETTINGS_FILE = 'settings.json';

const DEFAULTS = {
  botName: 'Super Bot',
  prefix: '.',
  ownerNumber: '',          // dígitos con código de país, ej: 5491155555555 (vacío = la cuenta vinculada es la dueña)
  mode: 'publico',          // publico | privado
  menuTheme: 'denji',       // denji | neon | simple
  maxDownloadMB: 60,        // límite de tamaño de descarga
  session: 'principal',     // nombre de la sesión activa
  pairing: {
    method: 'qr',           // qr | code
    number: ''              // número para código de 8 dígitos
  },
  bridge: {
    enabled: false,         // puente de reenvío activado
    source: null,           // JID del chat ORIGEN (donde tú envías los links)
    sourceName: '',
    destination: null,      // JID del chat DESTINO (donde caen los videos)
    destinationName: '',
    media: 'video',         // video | audio | documento | ambos
    caption: '🎬 *{title}*\nEste video te lo mando desde {platform} - bot\n🔗 {url}',  // 'off' = sin caption
    ownerOnly: true         // true = solo tus mensajes disparan el puente
  },
  youtube: {
    enabled: false,         // subir el video descargado a tu canal de YouTube
    title: '{title}',       // plantilla: {title} {url} {platform} — máx. 100 chars
    description: '🎬 {title}\n🔗 {url}',   // máx. 5000 chars
    privacyStatus: 'public',// public | unlisted | private
    categoryId: '22'        // 22 = People & Blogs
  },
  groups: {}                // ajustes por grupo: { welcome, antilink, customWelcome }
};

function deepMerge(base, extra) {
  const out = { ...base };
  for (const [k, v] of Object.entries(extra || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') {
      out[k] = deepMerge(base[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/** Carga los ajustes fusionados con los valores por defecto. */
function loadSettings() {
  const saved = readJson(SETTINGS_FILE, {});
  return deepMerge(DEFAULTS, saved);
}

/** Guarda cambios: acepta parciales anidados ({ bridge: { enabled: true } }). */
function saveSettings(patch) {
  const current = loadSettings();
  const merged = deepMerge(current, patch);
  writeJson(SETTINGS_FILE, merged);
  return merged;
}

/** Restablece los ajustes a fábrica. */
function resetSettings() {
  writeJson(SETTINGS_FILE, DEFAULTS);
  return loadSettings();
}

/** Error con mensaje pensado para mostrarse en WhatsApp / terminal. */
class BotError extends Error {
  constructor(userMessage, cause) {
    super(cause ? `${userMessage} (${cause})` : userMessage);
    this.name = 'BotError';
    this.userMessage = userMessage;
  }
}

/** ¿El remitente es el dueño? (fromMe, número configurado o la propia cuenta) */
function isOwnerJid(jid, settings, sock) {
  const d = digits(jid);
  if (!d) return false;
  if (settings.ownerNumber && d === digits(settings.ownerNumber)) return true;
  const botDigits = digits(sock?.user?.id || sock?.user?.lid || '');
  if (botDigits && d === botDigits) return true;
  // Si no hay ownerNumber configurado, la propia cuenta vinculada es la dueña
  if (!settings.ownerNumber && botDigits && d === botDigits) return true;
  return false;
}

/** ¿El remitente del mensaje soy yo mismo (fromMe)? */
function isFromMe(msg) {
  return !!msg?.key?.fromMe;
}

module.exports = {
  DEFAULTS,
  SETTINGS_FILE,
  loadSettings,
  saveSettings,
  resetSettings,
  isOwnerJid,
  isFromMe,
  BotError
};
