'use strict';

/**
 * Subida a YouTube — YouTube Data API v3 (OAuth2, sin dependencias externas).
 *
 * Flujo único de configuración: `npm run ytauth`
 *   1. Crea credenciales OAuth2 tipo "Aplicación web" en Google Cloud
 *      (URI de redirección: http://localhost:8787/callback)
 *   2. El script guarda client_id/secret en data/youtube-credentials.json
 *   3. Autorizas en el navegador → data/youtube-token.json (refresh_token)
 *
 * Luego el puente sube el video descargado al canal vinculado.
 */

const fs = require('fs');
const path = require('path');
const { ROOT, mimeFromExt } = require('./util');
const { BotError } = require('../config');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
const VIDEO_SCOPE = 'https://www.googleapis.com/auth/youtube.upload';

const dataDir = () => process.env.YT_DATA_DIR || path.join(ROOT, 'data');
const credsPath = () => path.join(dataDir(), 'youtube-credentials.json');
const tokenPath = () => path.join(dataDir(), 'youtube-token.json');

// ── Almacenamiento de credenciales ──────────────────────────────────────
function loadCredentials() {
  try {
    const c = JSON.parse(fs.readFileSync(credsPath(), 'utf8'));
    if (c?.client_id && c?.client_secret) return c;
    return null;
  } catch { return null; }
}

function loadToken() {
  try {
    const t = JSON.parse(fs.readFileSync(tokenPath(), 'utf8'));
    if (t?.refresh_token) return t;
    return null;
  } catch { return null; }
}

function saveCredentials(creds) {
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.writeFileSync(credsPath(), JSON.stringify({ client_id: creds.client_id, client_secret: creds.client_secret }, null, 2), { mode: 0o600 });
}

function saveToken(token) {
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.writeFileSync(tokenPath(), JSON.stringify(token, null, 2), { mode: 0o600 });
}

/** ¿Credenciales y token presentes? */
function isConfigured() {
  return !!(loadCredentials() && loadToken());
}

// ── Token de acceso (con caché en memoria) ───────────────────────────────
let cachedAccess = null; // { token, expiresAt }

function friendlyOAuthError(data) {
  const err = String(data?.error || '');
  const desc = String(data?.error_description || '');
  if (err === 'invalid_grant') {
    return new BotError('La autorización de YouTube caducó o fue revocada (las apps en modo "prueba" de Google Cloud ven el token a los 7 días). Ejecuta de nuevo: npm run ytauth');
  }
  if (err === 'invalid_client') {
    return new BotError('client_id / client_secret inválidos. Revisa la configuración con: npm run ytauth');
  }
  return new BotError(`Google rechazó la autenticación: ${[err, desc].filter(Boolean).join(' — ') || 'error desconocido'}`);
}

async function refreshAccessToken(creds, refreshToken) {
  if (cachedAccess && cachedAccess.expiresAt > Date.now() + 60 * 1000) return cachedAccess.token;
  const body = new URLSearchParams({
    client_id: creds.client_id,
    client_secret: creds.client_secret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  });
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw friendlyOAuthError(data);
  cachedAccess = {
    token: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000
  };
  return cachedAccess.token;
}

// ── Metadata del video ───────────────────────────────────────────────────
/** Renderiza título/descripción a partir de las plantillas de settings.youtube. */
function buildYouTubeMeta(yt, { title, url, platform }) {
  const render = (tpl, fallback) => String(tpl ?? fallback ?? '')
    .replace(/\{title\}/g, title || 'Video')
    .replace(/\{url\}/g, url || '')
    .replace(/\{platform\}/g, platform || '')
    .trim();
  const privacy = ['public', 'private', 'unlisted'].includes(String(yt?.privacyStatus)) ? yt.privacyStatus : 'public';
  return {
    title: (render(yt?.title, '{title}') || 'Video').replace(/\s+/g, ' ').slice(0, 100),
    description: render(yt?.description, '🎬 {title}\n🔗 {url}').slice(0, 5000),
    privacyStatus: privacy,
    categoryId: String(yt?.categoryId || '22') // 22 = People & Blogs
  };
}

// ── Upload ───────────────────────────────────────────────────────────────
function friendlyUploadError(status, data) {
  const reason = data?.error?.errors?.[0]?.reason || data?.error?.status || '';
  const message = data?.error?.message || `HTTP ${status}`;
  const map = {
    quotaExceeded: 'Cuota diaria de YouTube agotada. Subir un video cuesta 1600 de 10000 unidades/día; se renueva cada 24h.',
    uploadLimitExceeded: 'Alcanzaste el límite de subidas de tu canal en YouTube.',
    accessNotConfigured: 'La YouTube Data API v3 NO está habilitada en tu proyecto de Google Cloud. Habilítala y reintenta.',
    forbidden: 'Sin permiso para subir. Asegúrate de haber vinculado con el alcance youtube.upload (repite npm run ytauth).',
    mediaBodyRequired: 'El archivo de video está vacío o es ilegible.',
    invalidVideoMetadata: 'Título o descripción inválidos para YouTube.',
    forbiddenFileType: 'YouTube no acepta ese tipo de archivo.'
  };
  return new BotError(map[reason] || `YouTube rechazó la subida: ${message}`);
}

/**
 * Sube un video al canal vinculado mediante subida resumible.
 * @param {string} filePath ruta del archivo de video
 * @param {{title:string, description:string, privacyStatus:string, categoryId:string}} meta
 * @returns {Promise<{id:string, link:string}>}
 */
async function uploadVideo(filePath, meta) {
  const creds = loadCredentials();
  if (!creds) throw new BotError('Faltan las credenciales de Google. Ejecuta: npm run ytauth');
  const tok = loadToken();
  if (!tok) throw new BotError('Falta el refresh token (vinculación). Ejecuta: npm run ytauth');

  const accessToken = await refreshAccessToken(creds, tok.refresh_token);
  const stat = fs.statSync(filePath);
  if (stat.size === 0) throw new BotError('El archivo quedó vacío.');

  const mime = mimeFromExt(filePath).startsWith('video') ? mimeFromExt(filePath) : 'video/mp4';

  // 1) Iniciar sesión de subida resumible
  const initRes = await fetch(UPLOAD_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(stat.size),
      'X-Upload-Content-Type': mime
    },
    body: JSON.stringify({
      snippet: { title: meta.title, description: meta.description, categoryId: meta.categoryId },
      status: { privacyStatus: meta.privacyStatus, selfDeclaredMadeForKids: false }
    })
  });
  const initData = await initRes.json().catch(() => ({}));
  if (!initRes.ok) throw friendlyUploadError(initRes.status, initData);
  const sessionUrl = initRes.headers.get('location');
  if (!sessionUrl) throw new BotError('YouTube no devolvió la URL de subida resumible.');

  // 2) Enviar los bytes del video
  const buffer = fs.readFileSync(filePath);
  const putRes = await fetch(sessionUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Length': String(stat.size),
      'Content-Type': mime
    },
    body: buffer
  });
  const putData = await putRes.json().catch(() => ({}));
  if (!putRes.ok) throw friendlyUploadError(putRes.status, putData);
  if (!putData?.id) throw new BotError('YouTube no devolvió el ID del video subido.');

  return { id: putData.id, link: `https://youtu.be/${putData.id}` };
}

module.exports = {
  isConfigured,
  buildYouTubeMeta,
  uploadVideo,
  loadCredentials,
  loadToken,
  saveCredentials,
  saveToken,
  TOKEN_URL,
  UPLOAD_URL,
  VIDEO_SCOPE
};
