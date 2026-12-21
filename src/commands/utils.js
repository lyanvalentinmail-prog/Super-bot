'use strict';

const QRCode = require('qrcode');
const { getQuotedMessage, unwrapMessage } = require('../core/util');
const { downloadMessageMedia } = require('../core/media');
const { cleanupFile } = require('../core/downloader');
const path = require('path');
const { TMP_DIR, ensureDir } = require('../core/store');

const utils = [
  {
    name: 'vv',
    aliases: ['ver', 'viewonce', 'revelar'],
    category: 'utilidades',
    description: 'Reenvía una foto/video de "ver una vez" como media normal',
    usage: '.vv (responde a un view-once)',
    async handler(ctx) {
      const quoted = getQuotedMessage(ctx.msg);
      if (!quoted) return ctx.reply('✳️ Responde al mensaje de "ver una vez" con *.vv*');
      const inner = unwrapMessage(quoted.message);
      if (!inner) return ctx.reply('❌ No encontré contenido en ese mensaje.');
      if (inner.audioMessage) {
        const { buffer } = await downloadMessageMedia(quoted, 'audio');
        await ctx.sock.sendMessage(ctx.chat, { audio: buffer, mimetype: inner.audioMessage.mimetype || 'audio/ogg; codecs=opus', ptt: !!inner.audioMessage.ptt });
        return;
      }
      if (inner.imageMessage || inner.videoMessage) {
        const type = inner.imageMessage ? 'image' : 'video';
        const { buffer, mimetype } = await downloadMessageMedia(quoted, type);
        const caption = `👁️ View-once revelado${inner.imageMessage?.caption || inner.videoMessage?.caption ? ':\n' + (inner.imageMessage?.caption || inner.videoMessage?.caption) : ''}`;
        if (type === 'image') await ctx.sock.sendMessage(ctx.chat, { image: buffer, caption });
        else await ctx.sock.sendMessage(ctx.chat, { video: buffer, caption });
        return;
      }
      await ctx.reply('❌ Ese view-once no contiene imagen/video/audio soportado.');
    }
  },
  {
    name: 'qr',
    aliases: ['generarqr', 'codeqr'],
    category: 'utilidades',
    description: 'Genera un código QR a partir de un texto o link',
    usage: '.qr <texto o link>',
    async handler(ctx) {
      const text = ctx.text.trim();
      if (!text) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}qr* <texto o link>`);
      ensureDir(TMP_DIR);
      const file = path.join(TMP_DIR, `qr_${Date.now().toString(36)}.png`);
      await QRCode.toFile(file, text.slice(0, 1200), { width: 512, margin: 2 });
      await ctx.sock.sendMessage(ctx.chat, { image: { url: file }, caption: '🔳 Tu código QR' }, { quoted: ctx.msg });
      cleanupFile(file);
    }
  },
  {
    name: 'calc',
    aliases: ['calcular', 'math'],
    category: 'utilidades',
    description: 'Calculadora básica (+ - * / ^ % paréntesis)',
    usage: '.calc 2*(3+4)^2',
    async handler(ctx) {
      const raw = ctx.text.trim();
      if (!raw) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}calc* <expresión>`);
      const safe = raw.replace(/,/g, '.').replace(/\^/g, '**');
      if (!/^[0-9+\-*/().%\s*]+$/.test(safe)) {
        return ctx.reply('❌ Solo se permiten números y operadores (+ - * / ^ % ( )).');
      }
      try {
        // whitelist estricta de caracteres → evaluación segura sin acceso a globals
        const result = Function(`"use strict"; return (${safe});`)();
        if (typeof result !== 'number' || !Number.isFinite(result)) throw new Error('resultado inválido');
        await ctx.reply(`🧮 Resultado: *${result}*`);
      } catch {
        await ctx.reply('❌ Expresión inválida.');
      }
    }
  },
  {
    name: 'base64',
    aliases: ['b64', 'encode'],
    category: 'utilidades',
    description: 'Codifica un texto a Base64',
    usage: '.base64 <texto>',
    async handler(ctx) {
      const text = ctx.text.trim();
      if (!text) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}base64* <texto>`);
      await ctx.reply(`🔐 Base64:\n${Buffer.from(text, 'utf8').toString('base64')}`);
    }
  },
  {
    name: 'dbase64',
    aliases: ['decode', 'unbase64'],
    category: 'utilidades',
    description: 'Decodifica un texto Base64',
    usage: '.dbase64 <texto>',
    async handler(ctx) {
      const text = ctx.text.trim();
      if (!text) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}dbase64* <texto>`);
      try {
        const out = Buffer.from(text, 'base64').toString('utf8');
        if (!out || /[\u0000-\u0008]/.test(out)) throw new Error('no es base64 válido');
        await ctx.reply(`🔓 Decodificado:\n${out}`);
      } catch {
        await ctx.reply('❌ Eso no parece Base64 válido.');
      }
    }
  },
  {
    name: 'trad',
    aliases: ['traducir', 'translate'],
    category: 'utilidades',
    description: 'Traduce un texto. Al español por defecto: .trad <texto> · o .trad <código> <texto>',
    usage: '.trad hola mundo / .trad en hello world',
    async handler(ctx) {
      const args = ctx.args.slice();
      if (!args.length) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}trad* [en|es|pt|...] <texto>`);
      let target = 'es';
      if (/^[a-z]{2,3}$/i.test(args[0])) target = args.shift().toLowerCase();
      const text = args.join(' ').trim();
      if (!text) return ctx.reply('✳️ Falta el texto a traducir.');
      try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(text.slice(0, 1500))}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
        const data = await res.json();
        const translated = (data?.[0] || []).map((s) => s?.[0] || '').join('');
        if (!translated) throw new Error('respuesta vacía');
        await ctx.reply(`🌐 *Traducción* (→ ${target}):\n${translated}`);
      } catch {
        await ctx.reply('❌ No pude traducir ahora mismo. Intenta de nuevo.');
      }
    }
  },
  {
    name: 'clima',
    aliases: ['tiempo', 'weather'],
    category: 'utilidades',
    description: 'Clima actual de una ciudad (wttr.in)',
    usage: '.clima <ciudad>',
    async handler(ctx) {
      const city = ctx.text.trim();
      if (!city) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}clima* <ciudad>`);
      try {
        const res = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1&lang=es`, { signal: AbortSignal.timeout(12000) });
        if (!res.ok) throw new Error('wttr.in no respondió');
        const data = await res.json();
        const cur = data?.current_condition?.[0];
        const area = data?.nearest_area?.[0]?.areaName?.[0]?.value || city;
        if (!cur) throw new Error('sin datos');
        await ctx.reply([
          `🌤️ *Clima en ${area}*`,
          `🌡️ Temperatura: *${cur.temp_C}°C* (sensación ${cur.FeelsLikeC}°C)`,
          `☁️ Estado: ${cur.weatherDesc?.[0]?.value || '—'}`,
          `💧 Humedad: ${cur.humidity}% · 🌬️ Viento: ${cur.windspeedKmph} km/h`
        ].join('\n'));
      } catch {
        await ctx.reply('❌ No pude obtener el clima. Revisa el nombre de la ciudad.');
      }
    }
  },
  {
    name: 'ia',
    aliases: ['chatgpt', 'gpt', 'ask'],
    category: 'utilidades',
    description: 'Pregúntale algo a la IA',
    usage: '.ia <pregunta>',
    async handler(ctx) {
      const prompt = ctx.text.trim();
      if (!prompt) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}ia* <pregunta>`);
      try {
        const res = await fetch(`https://text.pollinations.ai/${encodeURIComponent(prompt.slice(0, 800))}`, { signal: AbortSignal.timeout(30000) });
        if (!res.ok) throw new Error('IA no disponible');
        let answer = (await res.text()).trim();
        if (!answer) throw new Error('respuesta vacía');
        if (answer.length > 3800) answer = answer.slice(0, 3800) + '…';
        await ctx.reply(`🤖 ${answer}`);
      } catch {
        await ctx.reply('❌ La IA no está disponible en este momento. Intenta de nuevo más tarde.');
      }
    }
  },
  {
    name: 'say',
    aliases: ['di', 'repite'],
    category: 'utilidades',
    description: 'El bot repite tu mensaje',
    usage: '.say <texto>',
    async handler(ctx) {
      const text = ctx.text.trim();
      if (!text) return ctx.reply(`✳️ Uso: *${ctx.settings.prefix}say* <texto>`);
      await ctx.reply(text);
    }
  }
];

module.exports = utils;
