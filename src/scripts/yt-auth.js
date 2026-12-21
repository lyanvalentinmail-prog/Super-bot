'use strict';

/**
 * npm run ytauth — Vincula tu cuenta de YouTube (una sola vez).
 *
 * Requisito previo (Google Cloud, gratis):
 *   1. https://console.cloud.google.com/ → crear proyecto
 *   2. Biblioteca de APIs → habilitar "YouTube Data API v3"
 *   3. Pantalla de consentimiento OAuth → External → nombre + tu correo como usuario de prueba
 *      (o publicar la app a "Producción" para que el token no caduque a los 7 días)
 *   4. Credenciales → "Crear ID de cliente OAuth" → "Aplicación web"
 *      → URI de redireccionamiento autorizado: http://localhost:8787/callback
 *   5. Copia el client_id y el client_secret
 *
 * Después: npm run ytauth → pega las dos cosas → autoriza en el navegador → listo.
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const readline = require('readline');
const { execFile } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const DATA_DIR = process.env.YT_DATA_DIR || path.join(ROOT, 'data');
const PORT = Number(process.env.YT_AUTH_PORT || 8787);
const REDIRECT_URI = `http://localhost:${PORT}/callback`;
const SCOPE = 'https://www.googleapis.com/auth/youtube.upload';
const TIMEOUT_MS = 3 * 60 * 1000;

const ask = (rl, q) => new Promise((res) => rl.question(q, res));

const HTML_OK = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Super Bot</title></head>
<body style="font-family:system-ui;background:#0d1117;color:#e6edf3;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">
<div style="text-align:center"><h1>🪚 ¡Vinculado!</h1><p>Tu cuenta de YouTube quedó vinculada con Super Bot.<br>Ya puedes cerrar esta pestaña y volver a Termux.</p></div>
</body></html>`;

const HTML_ERR = (msg) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Super Bot — error</title></head>
<body style="font-family:system-ui;background:#0d1117;color:#ff7b72;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">
<div style="text-align:center"><h1>❌ Error</h1><p>${String(msg).slice(0, 200)}</p></div>
</body></html>`;

async function main() {
  console.log('\n🪚 Super Bot — Vinculación con YouTube\n');
  console.log('Necesitas las credenciales OAuth de tu proyecto de Google Cloud.');
  console.log('(Instrucciones completas en el README → "Subir a YouTube" o en la cabecera de este script.)\n');
  console.log(`URI de redirección que debes declarar en Google Cloud: ${REDIRECT_URI}\n`);

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const client_id = (await ask(rl, 'Pega tu client_id: ')).trim();
  const client_secret = (await ask(rl, 'Pega tu client_secret: ')).trim();
  rl.close();

  if (!client_id || !client_secret) {
    console.error('❌ client_id y client_secret son obligatorios.');
    process.exit(1);
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, 'youtube-credentials.json'), JSON.stringify({ client_id, client_secret }, null, 2), { mode: 0o600 });
  console.log('\n✅ Credenciales guardadas en data/youtube-credentials.json');

  const authUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent'
  });

  console.log('\nAbre este enlace en el navegador del teléfono y autoriza la app:\n');
  console.log('   ' + authUrl + '\n');
  // En Termux abre el navegador automáticamente; si falla, el enlace está impreso
  execFile('termux-open-url', [authUrl], () => {});

  console.log('Esperando la autorización… (3 minutos)\n');

  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      server.close();
      reject(new Error('Se agotó el tiempo de espera (3 minutos). Ejecuta de nuevo: npm run ytauth'));
    }, TIMEOUT_MS);

    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url, `http://localhost:${PORT}`);
        if (url.pathname !== '/callback') {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not found');
          return;
        }
        const err = url.searchParams.get('error');
        const gotCode = url.searchParams.get('code');
        clearTimeout(timer);
        server.close();
        if (err) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(HTML_ERR(err === 'access_denied' ? 'Autorización denegada.' : err));
          reject(new Error(`Autorización denegada: ${err}`));
          return;
        }
        if (!gotCode) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(HTML_ERR('No llegó el código de autorización.'));
          reject(new Error('No llegó el código de autorización.'));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(HTML_OK);
        resolve(gotCode);
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Error interno');
        clearTimeout(timer);
        server.close();
        reject(e);
      }
    });
    server.listen(PORT, '127.0.0.1');
  });

  // Intercambiar el code por tokens (con refresh_token)
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id,
      client_secret,
      redirect_uri: REDIRECT_URI,
      grant_type: 'authorization_code'
    })
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.refresh_token) {
    console.error('\n❌ Google no devolvió un refresh_token.');
    console.error('Respuesta:', JSON.stringify(tokenData, null, 2));
    console.error('\nPistas:');
    console.error('  · ¿El URI de redirección declarado en Google Cloud es EXACTAMENTE', REDIRECT_URI + '?');
    console.error('  · ¿Ya habías autorizado antes y Google no reenvía refresh_token?');
    console.error('    Revoca el acceso en https://myaccount.google.com/permissions y repite.');
    process.exit(1);
  }

  fs.writeFileSync(path.join(DATA_DIR, 'youtube-token.json'), JSON.stringify({
    refresh_token: tokenData.refresh_token,
    scope: SCOPE,
    created_at: new Date().toISOString()
  }, null, 2), { mode: 0o600 });

  console.log('\n🎉 ¡Vinculado! Refresh token guardado en data/youtube-token.json');
  console.log('\nAhora activa la subida:');
  console.log('  · Desde WhatsApp: .yt on');
  console.log('  · Desde el panel  : 3) Personalizar → 8) GRUPOS → 9) YouTube → 1) Activar\n');
}

main().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});
