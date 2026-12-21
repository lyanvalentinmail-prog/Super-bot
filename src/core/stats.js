'use strict';

const { readJson, writeJson } = require('./store');

const FILE = 'stats.json';
let cache = null;

function load() {
  if (!cache) {
    cache = readJson(FILE, { startedAt: Date.now(), messages: 0, commands: 0, forwarded: 0, youtubeUploads: 0, lastError: null });
  }
  return cache;
}

function bump(key, by = 1) {
  const s = load();
  s[key] = (s[key] || 0) + by;
  writeJson(FILE, s);
  return s[key];
}

function setError(msg) {
  const s = load();
  s.lastError = { at: new Date().toISOString(), message: String(msg || '').slice(0, 300) };
  writeJson(FILE, s);
}

function resetStats(keepStart = true) {
  const startedAt = keepStart ? load().startedAt : Date.now();
  cache = { startedAt, messages: 0, commands: 0, forwarded: 0, youtubeUploads: 0, lastError: null };
  writeJson(FILE, cache);
}

function markStarted() {
  cache = { startedAt: Date.now(), messages: 0, commands: 0, forwarded: 0, youtubeUploads: 0, lastError: null };
  writeJson(FILE, cache);
  return cache;
}

function getStats() {
  return { ...load() };
}

module.exports = { bump, setError, resetStats, markStarted, getStats };
