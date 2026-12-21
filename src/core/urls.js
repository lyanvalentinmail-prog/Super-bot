'use strict';

/**
 * Detección de plataformas soportadas para descarga vía yt-dlp.
 * Se basa en el hostname para ser robusto ante rutas y query params.
 */

const PLATFORMS = [
  { id: 'tiktok',    name: 'TikTok',    hosts: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com', 'm.tiktok.com'] },
  { id: 'instagram', name: 'Instagram', hosts: ['instagram.com', 'www.instagram.com', 'm.instagram.com'] },
  { id: 'youtube',   name: 'YouTube',   hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'] },
  { id: 'pinterest', name: 'Pinterest', hosts: ['pinterest.com', 'www.pinterest.com', 'pinterest.cl', 'pinterest.es', 'pinterest.mx', 'pinterest.com.ar', 'pin.it', 'pinimg.com'] },
  { id: 'facebook',  name: 'Facebook',  hosts: ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com', 'fb.watch', 'fb.com'] },
  { id: 'twitter',   name: 'Twitter/X', hosts: ['twitter.com', 'www.twitter.com', 'mobile.twitter.com', 'x.com', 'www.x.com', 'mobile.x.com'] },
  { id: 'soundcloud',name: 'SoundCloud',hosts: ['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'] },
  { id: 'vimeo',     name: 'Vimeo',     hosts: ['vimeo.com', 'www.vimeo.com'] },
  { id: 'dailymotion', name: 'Dailymotion', hosts: ['dailymotion.com', 'www.dailymotion.com', 'dai.ly'] },
  { id: 'twitch',    name: 'Twitch',    hosts: ['twitch.tv', 'www.twitch.tv', 'clips.twitch.tv', 'm.twitch.tv'] }
];

/** Detecta la plataforma de una URL. Devuelve {id, name} o null. */
function detectPlatform(url) {
  let host;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  for (const p of PLATFORMS) {
    for (const h of p.hosts) {
      if (host === h || host.endsWith('.' + h)) return { id: p.id, name: p.name };
    }
  }
  return null;
}

/** Lista amigable para ayudas/menús. */
function platformNames() {
  return PLATFORMS.map((p) => p.name).join(', ');
}

module.exports = { PLATFORMS, detectPlatform, platformNames };
