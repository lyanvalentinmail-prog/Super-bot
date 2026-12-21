'use strict';

const { saveSettings } = require('../config');
const { VERSION } = require('../menu');

const owner = [
  {
    name: 'setprefix',
    aliases: ['prefijo'],
    category: 'owner',
    description: 'Cambia el prefijo de comandos (vacío = sin prefijo)',
    usage: '.setprefix !',
    ownerOnly: true,
    async handler(ctx) {
      const p = ctx.args[0] ?? '';
      saveSettings({ prefix: p });
      await ctx.reply(p ? `✅ Prefijo cambiado a: *${p}*` : '✅ Bot sin prefijo (los comandos se escriben directo).');
    }
  },
  {
    name: 'setnombre',
    aliases: ['botname', 'nombrebot'],
    category: 'owner',
    description: 'Cambia el nombre del bot (se muestra en el menú)',
    usage: '.setnombre Mi Bot',
    ownerOnly: true,
    async handler(ctx) {
      const name = ctx.text.trim();
      if (!name) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}setnombre* <nombre>`);
      saveSettings({ botName: name.slice(0, 40) });
      await ctx.reply(`✅ Nombre del bot: *${name.slice(0, 40)}*`);
    }
  },
  {
    name: 'setmenu',
    aliases: ['tema', 'settheme', 'menuthema'],
    category: 'owner',
    description: 'Cambia el estilo visual del menú: denji | neon | simple',
    usage: '.setmenu denji',
    ownerOnly: true,
    async handler(ctx) {
      const theme = (ctx.args[0] || '').toLowerCase();
      if (!['denji', 'neon', 'simple'].includes(theme)) {
        return ctx.reply('✳️ Temas disponibles: *denji* (por defecto), *neon*, *simple*.\nEjemplo: *.setmenu neon*');
      }
      saveSettings({ menuTheme: theme });
      await ctx.reply(`✅ Tema del menú: *${theme}*. Mira el resultado con *${ctx.settings.prefix}menu*`);
    }
  },
  {
    name: 'mode',
    aliases: ['modo', 'publico', 'privado'],
    category: 'owner',
    description: 'Cambia el modo del bot: publico | privado',
    usage: '.mode publico',
    ownerOnly: true,
    async handler(ctx) {
      const m = (ctx.args[0] || '').toLowerCase();
      if (!['publico', 'público', 'privado', 'private'].includes(m)) {
        return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}mode* publico|privado`);
      }
      const value = m.startsWith('priv') ? 'privado' : 'publico';
      saveSettings({ mode: value });
      await ctx.reply(value === 'privado'
        ? '🔒 Modo *privado*: solo tú puedes usar comandos.'
        : '🌍 Modo *público*: todos pueden usar comandos.');
    }
  },
  {
    name: 'setcaption',
    aliases: ['caption'],
    category: 'owner',
    description: 'Caption por defecto del puente. "off" para desactivar',
    usage: '.setcaption 🎬 {title} ({url})',
    ownerOnly: true,
    async handler(ctx) {
      const text = ctx.text.trim();
      if (!text) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}setcaption* <texto|off>\nPlaceholders: {title} {url} {platform}`);
      saveSettings({ bridge: { caption: text } });
      await ctx.reply(text.toLowerCase() === 'off' ? '✅ Caption desactivado.' : `✅ Caption del puente:\n${text}`);
    }
  },
  {
    name: 'maxmb',
    aliases: ['maxdescarga', 'limitemb'],
    category: 'owner',
    description: 'Tamaño máximo de descarga en MB (10–200)',
    usage: '.maxmb 80',
    ownerOnly: true,
    async handler(ctx) {
      const n = parseInt(ctx.args[0], 10);
      if (!Number.isFinite(n) || n < 10 || n > 200) {
        return ctx.reply('✳️ Indica un número entre 10 y 200. Ejemplo: *.maxmb 60*');
      }
      saveSettings({ maxDownloadMB: n });
      await ctx.reply(`✅ Tamaño máximo de descarga: *${n} MB*`);
    }
  },
  {
    name: 'restart',
    aliases: ['reiniciar'],
    category: 'owner',
    description: 'Reinicia el proceso del bot (el panel lo relanza si está activo)',
    usage: '.restart',
    ownerOnly: true,
    async handler(ctx) {
      await ctx.reply('♻️ Reiniciando el bot…');
      ctx.logger('[bot] Reinicio solicitado por el dueño.');
      setTimeout(() => process.exit(75), 1500);
    }
  },
  {
    name: 'version',
    aliases: ['v', 'ver'],
    category: 'owner',
    description: 'Muestra la versión del bot',
    usage: '.version',
    ownerOnly: true,
    async handler(ctx) {
      await ctx.reply(`🪚 *Super Bot* v${VERSION}`);
    }
  }
];

module.exports = owner;
