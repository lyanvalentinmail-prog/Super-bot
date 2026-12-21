#!/data/data/com.termux/files/usr/bin/bash
# Super Bot — instalador para Termux (Android)
# Uso en Termux:
#   pkg install git -y && git clone https://github.com/lyanvalentinmail-prog/Super-bot && cd Super-bot && bash install.sh

set -e

echo "🪚 Super Bot — Instalación en Termux"
echo "════════════════════════════════════"

if [ ! -d "/data/data/com.termux" ]; then
  echo "⚠️  Este script está pensado para Termux. (En Linux usa la opción 6 del panel)"
fi

echo "[1/5] Actualizando paquetes…"
pkg update -y && pkg upgrade -y

echo "[2/5] Instalando dependencias del sistema…"
pkg install -y git nodejs ffmpeg python

echo "[3/5] Instalando yt-dlp (descargas sin marca de agua)…"
pip install -U yt-dlp || python -m pip install -U yt-dlp

echo "[4/5] Instalando dependencias de Node…"
npm install --no-audit --no-fund

echo "[5/5] Verificando…"
ytdlp_path="$(command -v yt-dlp || true)"
ffmpeg_path="$(command -v ffmpeg || true)"
echo "  yt-dlp : ${ytdlp_path:-NO ENCONTRADO}"
echo "  ffmpeg : ${ffmpeg_path:-NO ENCONTRADO}"
node --version

echo ""
echo "✅ ¡Instalación completa!"
echo "   Ejecuta:  npm start"
echo "   y elige la opción 1 (Start) para vincular el bot."
echo "   Recomendado: código de 8 dígitos (opción 2 de vinculación)."
