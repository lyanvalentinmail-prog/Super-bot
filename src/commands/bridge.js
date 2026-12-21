'use strict';

const { saveSettings } = require('../config');
const { resolveChatPick, formatGroupsList } = require('../core/pickChat');

function bridgeStatus(ctx) {
  const b = ctx.settings.bridge || {};
  const srcName = b.sourceName || b.source;
  const dstName = b.destinationName || b.destination;
  const lines = [
    '🌉 *PUENTE DE REENVÍO*',
    '',
    `Estado   : ${b.enabled ? '✅ ACTIVADO' : '⛔ desactivado'}`,
    `📤 Origen: ${srcName || '_sin configurar_'}`,
    `📥 Destino: ${dstName || '_sin configurar_'}`,
    `🎚️ Tipo   : ${b.media || 'video'} (video | audio | documento | ambos)`,
    `👤 Solo dueño: ${b.ownerOnly ? 'sí' : 'no (cualquiera en el origen)'}`,
    `✏️ Caption: ${b.caption === 'off' || !b.caption ? 'desactivado' : `\n${b.caption}`}`,
    '',
    '*Comandos:*',
    `${ctx.settings.prefix}puente on|off — activar/desactivar`,
    `${ctx.settings.prefix}setfuente <n|número> — grupo origen`,
    `${ctx.settings.prefix}setdestino <n|número> — chat destino`,
    `${ctx.settings.prefix}puente video|audio|documento|ambos — tipo`,
    `${ctx.settings.prefix}puente caption <texto|off> — caption`,
    `${ctx.settings.prefix}puente soloyo|todos — quién dispara`,
    'Los {title} {url} {platform} del caption se reemplazan solos.'
  ];
  return lines.join('\n');
}

const bridge = [
  {
    name: 'grupos',
    aliases: ['groups', 'listagrupos', 'misgrupos'],
    category: 'puente',
    description: 'Lista los grupos que conoce el bot',
    usage: '.grupos',
    async handler(ctx) {
      await ctx.reply(formatGroupsList());
    }
  },
  {
    name: 'setfuente',
    aliases: ['setgrupo', 'setsource', 'origen'],
    category: 'puente',
    description: 'Establece el chat ORIGEN (donde tú envías los links)',
    usage: '.setfuente <número de .grupos | número telefónico | nombre>',
    ownerOnly: true,
    async handler(ctx) {
      const pick = resolveChatPick(ctx.text);
      if (pick.error) return ctx.reply(`❌ ${pick.error}`);
      const settings = saveSettings({ bridge: { source: pick.jid, sourceName: pick.name } });
      await ctx.reply(`✅ *Origen* configurado: *${pick.name}*\n${settings.bridge.destination ? 'Falta activarlo con *' + ctx.settings.prefix + 'puente on*' : 'Ahora configura el destino con *' + ctx.settings.prefix + 'setdestino*'}`);
    }
  },
  {
    name: 'setdestino',
    aliases: ['setdest', 'settarget', 'destino'],
    category: 'puente',
    description: 'Establece el chat DESTINO (donde caen los videos)',
    usage: '.setdestino <número de .grupos | número telefónico | nombre>',
    ownerOnly: true,
    async handler(ctx) {
      const pick = resolveChatPick(ctx.text);
      if (pick.error) return ctx.reply(`❌ ${pick.error}`);
      const settings = saveSettings({ bridge: { destination: pick.jid, destinationName: pick.name } });
      await ctx.reply(`✅ *Destino* configurado: *${pick.name}*\n${settings.bridge.source ? 'Actívalo con *' + ctx.settings.prefix + 'puente on*' : 'Ahora configura el origen con *' + ctx.settings.prefix + 'setfuente*'}`);
    }
  },
  {
    name: 'puente',
    aliases: ['bridge', 'reenviar', 'puenteinfo'],
    category: 'puente',
    description: 'Estado y configuración del puente de reenvío',
    usage: '.puente [on|off|video|audio|documento|ambos|caption <texto|off>|soloyo|todos]',
    ownerOnly: true,
    async handler(ctx) {
      const [sub, ...rest] = ctx.args;
      const arg = (sub || '').toLowerCase();
      const value = rest.join(' ').trim();

      switch (arg) {
        case '':
          return ctx.reply(bridgeStatus(ctx));
        case 'on': {
          const b = ctx.settings.bridge || {};
          if (!b.source || !b.destination) {
            return ctx.reply('⚠️ Configura primero *origen* y *destino* (.setfuente / .setdestino).');
          }
          saveSettings({ bridge: { enabled: true } });
          return ctx.reply('✅ Puente *ACTIVADO*. Los links que envíes en el origen se descargarán (sin marca de agua) y se reenviarán al destino.');
        }
        case 'off':
          saveSettings({ bridge: { enabled: false } });
          return ctx.reply('⛔ Puente *desactivado*.');
        case 'video':
        case 'audio':
        case 'documento':
        case 'ambos':
          saveSettings({ bridge: { media: arg } });
          return ctx.reply(`✅ Tipo de envío del puente: *${arg}*.`);
        case 'caption': {
          if (!value) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}puente caption* <texto|off>\nplaceholders: {title} {url} {platform}`);
          const caption = value.toLowerCase() === 'off' ? 'off' : value;
          saveSettings({ bridge: { caption } });
          return ctx.reply(caption === 'off' ? '✅ Caption desactivado.' : `✅ Caption actualizado:\n${caption}`);
        }
        case 'soloyo':
          saveSettings({ bridge: { ownerOnly: true } });
          return ctx.reply('✅ Ahora solo *tus* mensajes disparan el puente.');
        case 'todos':
          saveSettings({ bridge: { ownerOnly: false } });
          return ctx.reply('✅ Ahora *cualquier* mensaje en el origen con un link disparará el puente.');
        default:
          return ctx.reply(bridgeStatus(ctx));
      }
    }
  },
  {
    name: 'borrarpuente',
    aliases: ['resetpuente', 'quitarpuente'],
    category: 'puente',
    description: 'Borra origen/destino y desactiva el puente',
    usage: '.borrarpuente',
    ownerOnly: true,
    async handler(ctx) {
      saveSettings({ bridge: { enabled: false, source: null, sourceName: '', destination: null, destinationName: '' } });
      await ctx.reply('🧹 Puente borrado (origen y destino eliminados, desactivado).');
    }
  }
];

module.exports = bridge;
