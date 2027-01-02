#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INDEX_FILE="$APP_DIR/index.html"
APP_URL="file://$INDEX_FILE"

# 1. Пробуем запустить в режиме окна приложения (--app) в Chromium/Chrome/Edge
for bin in google-chrome chromium chromium-browser microsoft-edge; do
  if command -v "$bin" >/dev/null 2>&1; then
    nohup "$bin" --app="$APP_URL" --window-size=1280,760 --disable-extensions --no-first-run >/dev/null 2>&1 &
    exit 0
  fi
done

# 2. Запасной вариант: лёгкий локальный сервер на Python 3
if command -v python3 >/dev/null 2>&1; then
  exec python3 "$APP_DIR/server.py"
fi

# 3. Запасной вариант: открыть index.html в браузере по умолчанию
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$INDEX_FILE" >/dev/null 2>&1 &
elif command -v open >/dev/null 2>&1; then
  open "$INDEX_FILE"
else
  echo "Откройте файл вручную в браузере: $INDEX_FILE"
  exit 1
fi
