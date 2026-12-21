'use strict';

const { digits } = require('./util');

const TTL_MS = 60 * 1000;
const cache = new Map(); // jid -> { at, metadata }

/** Metadata de grupo con caché de 60s. */
async function getMetadata(sock, jid) {
  const hit = cache.get(jid);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.metadata;
  const metadata = await sock.groupMetadata(jid);
  cache.set(jid, { at: Date.now(), metadata });
  return metadata;
}

function invalidate(jid) {
  cache.delete(jid);
}

/** Lista de JIDs de admins (admin + superadmin). */
function adminJids(metadata) {
  return (metadata?.participants || [])
    .filter((p) => p.admin === 'admin' || p.admin === 'superadmin')
    .map((p) => p.id);
}

/** ¿El jid es admin en el grupo? Comparación por dígitos. */
function isAdminJid(metadata, jid) {
  const d = digits(jid);
  if (!d) return false;
  return adminJids(metadata).some((a) => digits(a) === d);
}

/** ¿El BOT es admin en el grupo? */
function isBotAdminJid(metadata, sock) {
  const botId = sock?.user?.id || '';
  return isAdminJid(metadata, botId) || isAdminJid(metadata, sock?.user?.lid || '');
}

/** Resuelve @mención o mensaje citado → JID del objetivo. */
function resolveTargetJid(ctx) {
  const ctxInfo = ctx.contextInfo || {};
  if (Array.isArray(ctxInfo.mentionedJid) && ctxInfo.mentionedJid.length) {
    return ctxInfo.mentionedJid[0];
  }
  if (ctx.quoted?.key?.participant) return ctx.quoted.key.participant;
  if (ctx.quoted?.key?.remoteJid && !String(ctx.quoted.key.remoteJid).endsWith('@g.us')) {
    return ctx.quoted.key.remoteJid;
  }
  return null;
}

module.exports = { getMetadata, invalidate, adminJids, isAdminJid, isBotAdminJid, resolveTargetJid };
