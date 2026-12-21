'use strict';

const { renderMenu, VERSION } = require('../menu');
const { loadSettings } = require('../config');
const { getStats } = require('../core/stats');
const { fmtUptime } = require('../core/util');

const main = [
  {
    name: 'menu',
    aliases: ['help', 'comandos', 'menú'],
    category: 'principal',
    description: 'Muestra el menú del bot (.menu <categoría|comando>)',
    usage: '.menu [categoría|comando]',
    async handler(ctx) {
      const commands = require('./index').listCommands();
      const text = renderMenu({
        settings: ctx.settings,
        commands,
        stats: getStats(),
        filter: ctx.text
      });
      await ctx.reply(text);
    }
  },
  {
    name: 'ping',
    aliases: ['p'],
    category: 'principal',
    description: 'Latencia del bot en milisegundos',
    usage: '.ping',
    async handler(ctx) {
      const start = Date.now();
      const sent = await ctx.sock.sendMessage(ctx.chat, { text: '🏓 Calculando…' }, { quoted: ctx.msg });
      const ms = Date.now() - start;
      try {
        await ctx.sock.sendMessage(ctx.chat, { text: `🏓 *Pong!*\n⚡ Respuesta: *${ms} ms*`, edit: sent.key });
      } catch {
        await ctx.reply(`🏓 *Pong!* ${ms} ms`);
      }
    }
  },
  {
    name: 'alive',
    aliases: ['estado', 'vivo'],
    category: 'principal',
    description: 'Verifica que el bot está en línea',
    usage: '.alive',
    async handler(ctx) {
      const stats = getStats();
      const uptime = fmtUptime(Date.now() - stats.startedAt);
      await ctx.reply(`✅ *${ctx.settings.botName}* está en línea.\n⏱️ Activo desde hace: *${uptime}*\n📨 Mensajes procesados: *${stats.messages}*`);
    }
  },
  {
    name: 'info',
    aliases: ['bot', 'infobot'],
    category: 'principal',
    description: 'Información del bot y del entorno',
    usage: '.info',
    async handler(ctx) {
      const stats = getStats();
      const uptime = fmtUptime(Date.now() - stats.startedAt);
      const b = ctx.settings.bridge || {};
      await ctx.reply([
        `🤖 *${ctx.settings.botName}* — v${VERSION}`,
        '',
        `◦ Prefijo: *${ctx.settings.prefix}*`,
        `◦ Modo: *${ctx.settings.mode}*`,
        `◦ Tema del menú: *${ctx.settings.menuTheme}*`,
        `◦ Activo: *${uptime}*`,
        `◦ Node.js: *${process.version}*`,
        `◦ Plataforma: *${process.platform}*`,
        `◦ Mensajes: *${stats.messages}* · Comandos: *${stats.commands}* · Reenvíos: *${stats.forwarded}*`,
        `◦ Puente: *${b.enabled ? 'activado' : 'desactivado'}* (${b.media || 'video'})`,
        '',
        'Desarrollado con @whiskeysockets/baileys'
      ].join('\n'));
    }
  },
  {
    name: 'repo',
    aliases: ['git', 'github'],
    category: 'principal',
    description: 'Enlace al repositorio del bot',
    usage: '.repo',
    async handler(ctx) {
      await ctx.reply('📦 *Super Bot*\nhttps://github.com/lyanvalentinmail-prog/Super-bot');
    }
  },
  {
    name: 'owner',
    aliases: ['creador', 'dueno'],
    category: 'principal',
    description: 'Muestra el contacto del dueño del bot',
    usage: '.owner',
    async handler(ctx) {
      const owner = ctx.settings.ownerNumber;
      if (!owner) {
        await ctx.reply('ℹ️ El dueño no configuró su número. Usa *.setnumero* desde el panel o pídele al admin que lo configure.');
        return;
      }
      await ctx.reply(`👑 Dueño del bot:\nhttps://wa.me/${owner.replace(/\D/g, '')}`);
    }
  }
];

module.exports = main;
