'use strict';

const { getMetadata, adminJids, resolveTargetJid, invalidate } = require('../core/groupMeta');
const { patchGroupSettings } = require('../core/groups');
const { readJson, writeJson } = require('../core/store');
const { digits } = require('../core/util');

const WARNS_FILE = 'warns.json';

function warnKey(chat, userJid) {
  return `${chat}:${digits(userJid)}`;
}

function getWarns() {
  return readJson(WARNS_FILE, {});
}

function setWarns(obj) {
  writeJson(WARNS_FILE, obj);
}

const groups = [
  {
    name: 'admins',
    aliases: ['administradores', 'mods'],
    category: 'grupos',
    description: 'Lista a los administradores del grupo',
    usage: '.admins',
    groupOnly: true,
    async handler(ctx) {
      const meta = await getMetadata(ctx.sock, ctx.chat);
      const admins = adminJids(meta);
      const mentions = admins.map((a) => a);
      const lines = admins.map((a, i) => `*${i + 1}.* @${digits(a)}`);
      await ctx.sock.sendMessage(ctx.chat, {
        text: `👑 *Admins de ${meta.subject}* (${admins.length})\n\n${lines.join('\n')}`,
        mentions
      }, { quoted: ctx.msg });
    }
  },
  {
    name: 'tagall',
    aliases: ['todos', 'mencionartodos'],
    category: 'grupos',
    description: 'Menciona a todos los miembros del grupo',
    usage: '.tagall [mensaje]',
    groupOnly: true,
    adminOnly: true,
    async handler(ctx) {
      const meta = await getMetadata(ctx.sock, ctx.chat);
      const participants = (meta.participants || []).map((p) => p.id);
      const body = ctx.text.trim() || '📢 ¡Atención a todos!';
      const mentions = participants;
      const lines = participants.map((p) => `@${digits(p)}`);
      await ctx.sock.sendMessage(ctx.chat, {
        text: `${body}\n\n${lines.join(' ')}`,
        mentions
      }, { quoted: ctx.msg });
    }
  },
  {
    name: 'hidetag',
    aliases: ['tag', 'mencionoculta', 'notify'],
    category: 'grupos',
    description: 'Envía un mensaje ocultando la mención a todos',
    usage: '.hidetag <mensaje>',
    groupOnly: true,
    adminOnly: true,
    async handler(ctx) {
      const meta = await getMetadata(ctx.sock, ctx.chat);
      const participants = (meta.participants || []).map((p) => p.id);
      const body = ctx.text.trim();
      if (!body) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}hidetag* <mensaje>`);
      await ctx.sock.sendMessage(ctx.chat, { text: body, mentions: participants }, { quoted: ctx.msg });
    }
  },
  {
    name: 'link',
    aliases: ['enlace', 'glink', 'invitar'],
    category: 'grupos',
    description: 'Obtiene el enlace de invitación del grupo',
    usage: '.link',
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
    async handler(ctx) {
      try {
        const code = await ctx.sock.groupInviteCode(ctx.chat);
        await ctx.reply(`🔗 Enlace de invitación:\nhttps://chat.whatsapp.com/${code}`);
      } catch {
        await ctx.reply('❌ No pude obtener el enlace. ¿El bot es administrador del grupo?');
      }
    }
  },
  {
    name: 'kick',
    aliases: ['echar', 'sacar', 'ban'],
    category: 'grupos',
    description: 'Expulsa a un miembro (responde o menciona)',
    usage: '.kick @usuario (o responde a su mensaje)',
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
    async handler(ctx) {
      const target = resolveTargetJid(ctx);
      if (!target) return ctx.reply('✳️ Menciona al usuario o responde a su mensaje.');
      try {
        await ctx.sock.groupParticipantsUpdate(ctx.chat, [target], 'remove');
        invalidate(ctx.chat);
        await ctx.reply(`✅ @${digits(target)} fue expulsado del grupo.`, { mentions: [target] });
      } catch (err) {
        await ctx.reply('❌ No pude expulsarlo. ¿El bot es administrador?');
      }
    }
  },
  {
    name: 'promote',
    aliases: ['ascender', 'daradmin'],
    category: 'grupos',
    description: 'Promueve a un miembro a administrador',
    usage: '.promote @usuario',
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
    async handler(ctx) {
      const target = resolveTargetJid(ctx);
      if (!target) return ctx.reply('✳️ Menciona al usuario o responde a su mensaje.');
      try {
        await ctx.sock.groupParticipantsUpdate(ctx.chat, [target], 'promote');
        invalidate(ctx.chat);
        await ctx.reply(`✅ @${digits(target)} ahora es administrador.`, { mentions: [target] });
      } catch {
        await ctx.reply('❌ No pude promoverlo. ¿El bot es administrador?');
      }
    }
  },
  {
    name: 'demote',
    aliases: ['degradar', 'quitaradmin'],
    category: 'grupos',
    description: 'Quita el rango de administrador a un miembro',
    usage: '.demote @usuario',
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
    async handler(ctx) {
      const target = resolveTargetJid(ctx);
      if (!target) return ctx.reply('✳️ Menciona al usuario o responde a su mensaje.');
      try {
        await ctx.sock.groupParticipantsUpdate(ctx.chat, [target], 'demote');
        invalidate(ctx.chat);
        await ctx.reply(`✅ @${digits(target)} ya no es administrador.`, { mentions: [target] });
      } catch {
        await ctx.reply('❌ No pude degradarlo. ¿El bot es administrador?');
      }
    }
  },
  {
    name: 'del',
    aliases: ['delete', 'borrar'],
    category: 'grupos',
    description: 'Borra un mensaje respondiéndolo (del bot o de otro)',
    usage: '.del (responde a un mensaje)',
    groupOnly: true,
    adminOnly: true,
    async handler(ctx) {
      const quoted = ctx.quoted;
      if (!quoted?.key) return ctx.reply('✳️ Responde al mensaje que quieres borrar.');
      try {
        await ctx.sock.sendMessage(ctx.chat, { delete: quoted.key });
      } catch {
        await ctx.reply('❌ No pude borrar ese mensaje (¿es tuyo o del bot?).');
      }
    }
  },
  {
    name: 'encuesta',
    aliases: ['poll', 'votacion'],
    category: 'grupos',
    description: 'Crea una encuesta. Formato: pregunta|op1|op2|op3 (máx. 12)',
    usage: '.encuesta ¿Mejor color?|Rojo|Azul|Verde',
    groupOnly: true,
    async handler(ctx) {
      const parts = ctx.text.split('|').map((s) => s.trim()).filter(Boolean);
      if (parts.length < 3) return ctx.reply('✳️ Necesitas una pregunta y al menos 2 opciones.\nEjemplo: *.encuesta ¿Pizza o sushi?|Pizza|Sushi*');
      const [name, ...values] = parts;
      try {
        await ctx.sock.sendMessage(ctx.chat, {
          poll: { name: name.slice(0, 255), values: values.slice(0, 12).map((v) => v.slice(0, 100)), selectableCount: 1 }
        }, { quoted: ctx.msg });
      } catch (err) {
        await ctx.reply('❌ No se pudo crear la encuesta en este chat.');
      }
    }
  },
  {
    name: 'warn',
    aliases: ['advertir', 'advertencia'],
    category: 'grupos',
    description: 'Advierte a un miembro. A las 3 advertencias, se expulsa',
    usage: '.warn @usuario [razón] (o responde a su mensaje)',
    groupOnly: true,
    adminOnly: true,
    async handler(ctx) {
      const target = resolveTargetJid(ctx);
      if (!target) return ctx.reply('✳️ Menciona al usuario o responde a su mensaje.');
      const warns = getWarns();
      const key = warnKey(ctx.chat, target);
      warns[key] = (warns[key] || 0) + 1;
      const count = warns[key];
      setWarns(warns);
      const meta = await getMetadata(ctx.sock, ctx.chat).catch(() => null);
      const botIsAdmin = meta ? isBotAdmin(meta, ctx.sock) : false;
      if (count >= 3 && botIsAdmin) {
        delete warns[key];
        setWarns(warns);
        try { await ctx.sock.groupParticipantsUpdate(ctx.chat, [target], 'remove'); invalidate(ctx.chat); } catch { /* sin permisos */ }
        return ctx.reply(`🚫 @${digits(target)} llegó a *3 advertencias* y fue expulsado.`, { mentions: [target] });
      }
      await ctx.reply(`⚠️ @${digits(target)} — advertencia *${count}/3*.${count === 2 ? ' A la próxima, se va.' : ''}`, { mentions: [target] });
    }
  },
  {
    name: 'warns',
    aliases: ['advertencias'],
    category: 'grupos',
    description: 'Muestra las advertencias de un miembro',
    usage: '.warns @usuario',
    groupOnly: true,
    async handler(ctx) {
      const target = resolveTargetJid(ctx);
      if (!target) return ctx.reply('✳️ Menciona al usuario o responde a su mensaje.');
      const warns = getWarns();
      const count = warns[warnKey(ctx.chat, target)] || 0;
      await ctx.reply(`⚠️ @${digits(target)} tiene *${count}/3* advertencias.`, { mentions: [target] });
    }
  },
  {
    name: 'resetwarn',
    aliases: ['delwarn', 'quitaadvertencia'],
    category: 'grupos',
    description: 'Borra las advertencias de un miembro',
    usage: '.resetwarn @usuario',
    groupOnly: true,
    adminOnly: true,
    async handler(ctx) {
      const target = resolveTargetJid(ctx);
      if (!target) return ctx.reply('✳️ Menciona al usuario o responde a su mensaje.');
      const warns = getWarns();
      delete warns[warnKey(ctx.chat, target)];
      setWarns(warns);
      await ctx.reply(`✅ Advertencias de @${digits(target)} borradas.`, { mentions: [target] });
    }
  },
  {
    name: 'antilink',
    aliases: ['antienlaces'],
    category: 'grupos',
    description: 'Activa/desactiva el bloqueo de enlaces de no-admins',
    usage: '.antilink on|off',
    groupOnly: true,
    adminOnly: true,
    async handler(ctx) {
      const arg = (ctx.args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(arg)) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}antilink* on|off`);
      patchGroupSettings(ctx.chat, { antilink: arg === 'on' });
      await ctx.reply(arg === 'on' ? '✅ Antilink activado. Los enlaces de no-admins serán borrados.' : '⛔ Antilink desactivado.');
    }
  },
  {
    name: 'welcome',
    aliases: ['bienvenida'],
    category: 'grupos',
    description: 'Activa/desactiva la bienvenida de nuevos miembros',
    usage: '.welcome on|off',
    groupOnly: true,
    adminOnly: true,
    async handler(ctx) {
      const arg = (ctx.args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(arg)) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}welcome* on|off`);
      patchGroupSettings(ctx.chat, { welcome: arg === 'on' });
      await ctx.reply(arg === 'on' ? '✅ Bienvenida activada para este grupo.' : '⛔ Bienvenida desactivada.');
    }
  },
  {
    name: 'setwelcome',
    aliases: ['bienvenidatexto'],
    category: 'grupos',
    description: 'Mensaje de bienvenida personalizado. Usa {user} y {group}',
    usage: '.setwelcome ¡Hola {user}! Bienvenido a {group} 🎉',
    groupOnly: true,
    adminOnly: true,
    async handler(ctx) {
      const text = ctx.text.trim();
      if (!text) return ctx.reply('✳️ Escribe el mensaje. Placeholders: {user} {group}. Ejemplo:\n*.setwelcome* ¡Bienvenido {user} a {group}!');
      patchGroupSettings(ctx.chat, { customWelcome: text });
      await ctx.reply(`✅ Bienvenida personalizada guardada:\n${text}`);
    }
  }
];

// helper local (evita import circular en groupMeta)
function isBotAdmin(metadata, sock) {
  try {
    const admins = new Set(adminJids(metadata).map((j) => digits(j)));
    return admins.has(digits(sock?.user?.id)) || admins.has(digits(sock?.user?.lid));
  } catch {
    return false;
  }
}

module.exports = groups;
