# 🪚 Super Bot

**Bot de WhatsApp para Termux (Android) basado en [@whiskeysockets/baileys](https://github.com/WhiskeySockets/Baileys), con panel de control de terminal estilo [DenjiBot](https://github.com/lyanvalentinmail-prog/DenjiBot).**

La función estrella: un **puente de reenvío**. Configuras un **chat origen** (el grupo donde tú mandas) y un **chat destino** (otro grupo o un chat privado). Cuando envías un link de **TikTok, Instagram, YouTube, Pinterest, Facebook, Twitter/X** y más, el bot lo descarga **sin marca de agua** y lo reenvía al destino automáticamente.

```
Tú (origen) ──► "mirá esto https://tiktok.com/@user/video/..." ──► bot descarga sin marca de agua
                                                              └─► chat destino recibe el MP4 🎬
```

---

## ✨ Funciones

- **🌉 Puente de reenvío** — Detecta links en tu grupo origen y reenvía el video sin marca de agua al destino (o solo el audio, o como documento). Caption personalizable (`{title}`, `{url}`, `{platform}`).
- **⬇️ Descargas** — YouTube (video/audio MP3), TikTok sin marca de agua, Instagram (reels/posts), Pinterest, Facebook, Twitter/X, SoundCloud, Spotify (vía YouTube).
- **🎭 Stickers** — Imagen/video → sticker, sticker → imagen, video → MP3.
- **👥 Grupos** — `.tagall`, `.hidetag`, `.admins`, `.kick`, `.promote`, `.demote`, `.link`, `.encuesta`, `.warn` (3 = kick), `.antilink`, `.welcome` con mensajes personalizados, `.del`.
- **🛠️ Utilidades** — `.vv` (revelar "ver una vez"), `.qr`, `.calc`, `.trad`, `.clima`, `.ia`, `.base64`.
- **📋 Menú** — `.menu` con 3 estilos visuales (`denji`, `neon`, `simple`), por categorías o por comando.
- **🖥️ Panel para Termux** (`npm start`) — Iniciar/detener el bot, consola en vivo, personalización (incluida la sección **GRUPOS** del puente), gestión de sesiones, actualización y borrado de datos.

---

## 📱 Instalación en Termux

> Necesitas **Node.js 18+** (en Termux se instala con `pkg install nodejs`), **ffmpeg** y **yt-dlp**.

```bash
pkg update && pkg upgrade -y && pkg install -y git
git clone https://github.com/lyanvalentinmail-prog/Super-bot && cd Super-bot
bash install.sh          # instala ffmpeg, yt-dlp y dependencias de Node
npm start                # abre el panel
```

Si clonaste en `/sdcard`, instala con `npm install --no-bin-links`.

En la opción **1 (Start)** elige el método:
- **Código QR** — lo escaneas con la cámara del teléfono.
- **Código de 8 dígitos** *(recomendado en Termux)* — escribe el número de tu WhatsApp; aparece un código tipo `ABCD-1234` que ingresas en *WhatsApp → Dispositivos vinculados → Vincular con el número de teléfono*.

Una vez vinculado, el bot se reconecta solo.

---

## 🌉 Puente de reenvío (la parte importante)

### Desde el panel (recomendado)

1. `npm start` → **3) Personalizar** → **8) 🌉 GRUPOS — Puente de reenvío**
2. **2) Establecer ORIGEN** — el grupo donde TÚ envías los links (puedes elegirlo por número de la lista, pegando el JID, escribiendo el nombre o un número telefónico).
3. **3) Establecer DESTINO** — el grupo o persona que recibirá los videos (un número telefónico = chat privado).
4. Opcional: **4) Tipo de envío** (`video` / `audio` / `documento` / `ambos`), **6) Solo yo / cualquiera**, **7) Caption**.
5. **5) Activar el puente** → listo. Header dirá `Puente: ON`.

> 💡 La lista de grupos se llena cuando el bot ha estado encendido al menos una vez (opción 1) y está en esos grupos.

### Desde WhatsApp (comandos)

```
.grupos                 → lista numerada de grupos que conoce el bot
.setfuente 1            → el grupo origen es el #1 de la lista (o .setfuente 12036…@g.us)
.setdestino 5491155555555  → destino = chat privado con ese número (o .setdestino 2)
.puente                 → estado del puente
.puente on | off        → activar / desactivar
.puente audio           → enviar solo el MP3 (video | audio | documento | ambos)
.puente caption 🎬 {title} — {platform}   → caption personalizado (o "off")
.puente soloyo | todos  → quién dispara el puente
.borrarpuente           → borrar origen/destino y desactivar
```

### Cómo funciona

- Solo actúa en el **chat origen**. Detecta URLs soportadas (TikTok incl. `vm.tiktok.com`, Instagram reels/posts, YouTube incl. Shorts, Pinterest incl. `pin.it`, Facebook incl. `fb.watch`, Twitter/X, SoundCloud, Vimeo, Dailymotion, Twitch).
- Descarga con **yt-dlp** en el mejor formato **≤ 720p** y lo reenvía al destino.
- **Sin marca de agua** en TikTok (usa la fuente directa, no el re-upload marcado).
- Por defecto **solo TUS mensajes** disparan el puente (`ownerOnly`). Cámbialo con `.puente todos` si quieres que cualquiera en el origen lo use.
- Los links repetidos en 2 minutos no se reenvían dos veces.
- Tamaño máximo: **60 MB** por defecto (`.maxmb 80` para cambiarlo).
- Caption por defecto: `🎬 *{title}*` + `Este video te lo mando desde {platform} - bot` + `{url}`. Los placeholders `{title}`, `{url}`, `{platform}` se reemplazan solos.
  - Así, un link de TikTok llega como: *"Este video te lo mando desde TikTok - bot"* (con Instagram diría "desde Instagram - bot", etc.).
  - Puedes cambiarlo cuando quieras: `.setcaption <texto|off>` o desde el panel (Personalizar/GRUPOS → Caption).

### Ejemplo real

1. Configuras: origen = *Mis Linkazos 🔥*, destino = *+5491198765432* (tu privado), tipo = `ambos`.
2. Envías en *Mis Linkazos 🔥*: `mirá esto https://www.tiktok.com/@canal/video/7234567890`
3. El bot responde "⬇️ Encontré un link…", descarga el video y te manda al privado: el **MP4 sin marca de agua**, su **MP3**, y reacciona ✅ en el grupo.

---

## 📋 Menú de comandos

Prefijo por defecto: `.` · Cambia con `.setprefix` o desde el panel.

### 📋 Principal
| Comando | Descripción |
| --- | --- |
| `.menu [categoría\|comando]` | Menú completo, una sección o la ficha de un comando |
| `.ping` | Latencia del bot |
| `.alive` / `.info` / `.repo` / `.owner` | Estado, información, repositorio y contacto del dueño |

### ⬇️ Descargas
| Comando | Descripción |
| --- | --- |
| `.play <búsqueda/link>` | YouTube → MP3 |
| `.playvid <búsqueda/link>` | YouTube → MP4 |
| `.ytmp3 <link>` / `.ytmp4 <link>` | Link de YouTube → MP3 / MP4 |
| `.tiktok <link>` | TikTok **sin marca de agua** |
| `.ig <link>` | Instagram (reels, posts, tv) |
| `.pinterest <link>` | Pinterest (videos/imágenes) |
| `.facebook <link>` / `.fb` | Facebook / fb.watch |
| `.twitter <link>` / `.x` | Twitter/X |
| `.soundcloud <link>` | SoundCloud → audio |
| `.spotify <búsqueda>` | Canción → MP3 (se busca en YouTube) |

### 🎭 Stickers
`.sticker` (responde a imagen/video) · `.toimg` (sticker → PNG) · `.toaudio` (video → MP3)

### 🌉 Puente
`.grupos` · `.setfuente` · `.setdestino` · `.puente` · `.borrarpuente` *(detalle arriba)*

### 👥 Grupos
`.admins` · `.tagall` · `.hidetag` · `.link` · `.kick` · `.promote` · `.demote` · `.del` · `.encuesta pregunta|op1|op2` · `.warn` (a la 3ª expulsa) · `.warns` · `.resetwarn` · `.antilink on|off` · `.welcome on|off` · `.setwelcome <texto con {user} {group}>`

### 🛠️ Utilidades
`.vv` (revelar "ver una vez") · `.qr <texto>` · `.calc` · `.base64` / `.dbase64` · `.trad <texto>` (o `.trad en <texto>`) · `.clima <ciudad>` · `.ia <pregunta>` · `.say`

### 👑 Owner
`.setprefix` · `.setnombre` · `.setmenu denji|neon|simple` · `.mode publico|privado` · `.setcaption` · `.maxmb` · `.restart` · `.version`

---

## 🖥️ Panel de control (`npm start`)

| Atajo | Qué hace |
| :-: | --- |
| `1` | **Start** — inicia el bot (QR o código de 8 dígitos) |
| `2` | **Consola** — logs en vivo (`r` reinicia · `x` detiene · `d` dashboard · `q` vuelve) |
| `3` | **Personalizar** — nombre, prefijo, dueño, modo (público/privado), tema del menú, límite MB… y **GRUPOS** (el puente) |
| `4` | **Sesiones** — ver, cambiar, crear y eliminar sesiones en `sessions/` |
| `5` | **Actualizar** — `git pull` + `npm install` |
| `6` | **Dependencias** — instala ffmpeg, yt-dlp, Node… (Termux) |
| `7` | **Eliminar datos** — tmp / sesión / todas las sesiones / ajustes / fábrica |
| `8` | **Detener** — detiene el bot |
| `0` | **Salir** — cierra el panel |

Otras formas de arrancar: `npm run bot` (sin panel) · `npm run qr` · `npm run code` · `npm run reset` (borrado de fábrica con confirmación).

---

## ⚙️ Configuración y archivos

| Archivo | Contenido |
| --- | --- |
| `data/settings.json` | Ajustes: nombre, prefijo, dueño, modo, tema, límite MB y el **puente** (`bridge.*`) |
| `data/groups.json` | Caché de grupos + ajustes por grupo (`welcome`, `antilink`, `customWelcome`) |
| `data/warns.json` | Advertencias por grupo/usuario |
| `data/stats.json` | Contadores para el dashboard del panel |
| `sessions/<nombre>/` | Sesión de WhatsApp (⚠️ **nunca** subas esto a GitHub; ya está en `.gitignore`) |
| `tmp/` | Descargas temporales (se limpian al iniciar y tras cada envío) |

---

## 🩺 Solución de problemas

- **"yt-dlp no está instalado"** → `pip install -U yt-dlp` (o la opción 6 del panel). Para actualizar tras cambios de TikTok/IG: `pip install -U yt-dlp` de nuevo.
- **Instagram no descarga** → el post/reel debe ser **público**; Meta bloquea contenido privado o requiere login.
- **TikTok con error raro** → actualiza yt-dlp (`pip install -U yt-dlp`); TikTok cambia sus APIs seguido.
- **No aparecen grupos en `.grupos`** → el bot necesita estar en línea al menos una vez después de entrar al grupo (opción 1 del panel).
- **El bot se desvinculó (401)** → borra la sesión y vincula de nuevo: opción 7 del panel → "Borrar sesión activa", o `rm -rf sessions/principal`.
- **El video no llega al destino pero sí al chat** → verifica con `.puente` que `📥 Destino` es correcto; si es un grupo, el bot debe seguir siendo miembro de él.
- **Archivos muy grandes** → súbele el límite: `.maxmb 100` (tope 200 MB) o desde el panel (opción 3 → 6).
- **"ffmpeg no está instalado"** (stickers/ambos) → `pkg install ffmpeg`.
- **Código 408 / no conecta** → en Termux suele ser falta de red o fecha incorrecta; reinicia con `.restart` o revisa `npm start` → 2 (consola).

---

## ⚠️ Aviso

Super Bot usa la API **no oficial** de WhatsApp (Baileys). Úsalo con responsabilidad: se recomienda un **número secundario**. Descargar contenido de plataformas ajenas puede violar sus términos de servicio — úsalo para contenido propio o con permiso.

## 📁 Estructura

```
Super-bot/
├── index.js            → panel de control (npm start)
├── install.sh          → instalador para Termux
├── src/
│   ├── bot.js          → conexión Baileys (QR / código de 8 dígitos)
│   ├── handler.js      → enrutador de mensajes (puente, antilink, comandos)
│   ├── menu.js         → renderizador de .menu (denji/neon/simple)
│   ├── config.js       → ajustes (data/settings.json)
│   ├── core/           → util, yt-dlp, ffmpeg, grupos, stats, pickers
│   ├── features/       → puente (bridge) y envío de descargas
│   ├── commands/       → main, downloads, stickers, puente, grupos, utils, owner
│   ├── panel/          → panel interactivo de la terminal
│   └── scripts/reset.js
├── data/ · sessions/ · tmp/
```

## 🙏 Créditos

- Panel y estética inspirados en [DenjiBot](https://github.com/lyanvalentinmail-prog/DenjiBot) (mismo autor).
- Base: [Baileys](https://github.com/WhiskeySockets/Baileys) de WhiskeySockets.
- Descargas: [yt-dlp](https://github.com/yt-dlp/yt-dlp).
