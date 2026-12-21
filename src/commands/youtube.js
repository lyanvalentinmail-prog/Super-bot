'use strict';

const { saveSettings } = require('../config');
const { isConfigured } = require('../core/youtube');

const PRIVACY_ES = { public: 'público 🌍', unlisted: 'no listado 🔗', private: 'privado 🔒' };

function ytStatus(ctx) {
  const yt = ctx.settings.youtube || {};
  const linked = isConfigured();
  return [
    '📺 *YOUTUBE — Subida automática al canal*',
    '',
    `Credenciales Google : ${linked ? '✅ configuradas' : '❌ faltan (npm run ytauth)'}`,
    `Vinculación         : ${linked ? '✅ refresh token guardado' : '❌ pendiente'}`,
    `Subida              : ${yt.enabled ? '✅ ACTIVADA' : '⛔ desactivada'}`,
    `Privacidad          : ${PRIVACY_ES[yt.privacyStatus] || yt.privacyStatus}`,
    `Título              : ${yt.title || '{title}'}`,
    `Descripción         : ${(yt.description || '').replace(/\n/g, ' | ').slice(0, 120)}`,
    '',
    `*Comandos:*`,
    `${ctx.settings.prefix}yt on|off — activar/desactivar`,
    `${ctx.settings.prefix}yt privacy publico|no listado|privado`,
    `${ctx.settings.prefix}yt title <texto|default>`,
    `${ctx.settings.prefix}yt desc <texto|default>`,
    `${ctx.settings.prefix}yt auth — cómo vincular (npm run ytauth)`,
    '',
    'Placeholders: {title} {url} {platform}.',
    'Cuota: subir un video cuesta 1600/10000 unidades/día (~6 videos/día).'
  ].join('\n');
}

const YT_AUTH_HELP = [
  '📺 *Cómo vincular tu cuenta de YouTube* (una sola vez):',
  '',
  '1. En https://console.cloud.google.com/ crea un proyecto',
  '2. Biblioteca de APIs → habilita *YouTube Data API v3*',
  '3. Pantalla de consentimiento OAuth → External → pon tu correo como usuario de prueba',
  '4. Credenciales → Crear ID de cliente OAuth → *Aplicación web*',
  '   → URI de redirección: http://localhost:8787/callback',
  '5. En Termux ejecuta: *npm run ytauth*',
  '6. Pega client_id y client_secret, autoriza en el navegador',
  '7. Activa con *.yt on*'
].join('\n');

const youtube = [
  {
    name: 'yt',
    aliases: ['youtube', 'youtubedl', 'subiryt'],
    category: 'puente',
    description: 'Estado y configuración de la subida a YouTube',
    usage: '.yt [on|off|privacy <publico|no listado|privado>|title <texto|default>|desc <texto|default>|auth]',
    ownerOnly: true,
    async handler(ctx) {
      const [sub, ...rest] = ctx.args;
      const arg = (sub || '').toLowerCase();
      const value = rest.join(' ').trim();

      switch (arg) {
        case '':
          return ctx.reply(ytStatus(ctx));

        case 'on': {
          if (!isConfigured()) {
            return ctx.reply(`❌ YouTube no está vinculado todavía.\n\n${YT_AUTH_HELP}`);
          }
          saveSettings({ youtube: { enabled: true } });
          return ctx.reply('✅ Subida a YouTube *ACTIVADA*. Cada video que pase por el puente se subirá a tu canal (además de enviarse a WhatsApp, si el destino está configurado).');
        }

        case 'off':
          saveSettings({ youtube: { enabled: false } });
          return ctx.reply('⛔ Subida a YouTube *desactivada*. El puente seguirá reenviando por WhatsApp.');

        case 'privacy': {
          const v = value.toLowerCase().replace(/\s+/g, ' ');
          const map = {
            publico: 'public', public: 'public', publica: 'public',
            'no listado': 'unlisted', nolistado: 'unlisted', unlisted: 'unlisted', enlace: 'unlisted',
            privado: 'private', privada: 'private', private: 'private'
          };
          const privacyStatus = map[v];
          if (!privacyStatus) {
            return ctx.reply('✳️ Uso: *.yt privacy* publico|no listado|privado');
          }
          saveSettings({ youtube: { privacyStatus } });
          return ctx.reply(`✅ Privacidad de los videos: *${PRIVACY_ES[privacyStatus]}*.`);
        }

        case 'title': {
          if (!value) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}yt title* <texto|default>\nPlaceholders: {title} {url} {platform} · máx. 100 caracteres`);
          const title = value.toLowerCase() === 'default' ? '{title}' : value.slice(0, 100);
          saveSettings({ youtube: { title } });
          return ctx.reply(`✅ Título de los videos: *${title}*`);
        }

        case 'desc': {
          if (!value) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}yt desc* <texto|default>\nPlaceholders: {title} {url} {platform}`);
          const description = value.toLowerCase() === 'default' ? '🎬 {title}\n🔗 {url}' : value.slice(0, 5000);
          saveSettings({ youtube: { description } });
          return ctx.reply(`✅ Descripción de los videos actualizada.`);
        }

        case 'auth':
          return ctx.reply(YT_AUTH_HELP);

        default:
          return ctx.reply(ytStatus(ctx));
      }
    }
  }
];

module.exports = youtube;
module.exports.YT_AUTH_HELP = YT_AUTH_HELP;
