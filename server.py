#!/usr/bin/env python3
"""
Sello — лёгкий локальный HTTP-сервер без внешних зависимостей.
Работает на Windows, Linux и macOS (включая слабые ПК 2013 года).
Запускает интерфейс на http://localhost:8765 и автоматически открывает браузер.
"""

import http.server
import os
import socket
import socketserver
import sys
import threading
import webbrowser
from pathlib import Path

DEFAULT_PORT = 8765
HOST = "127.0.0.1"
APP_DIR = Path(__file__).resolve().parent


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    """Раздаёт статические файлы проекта с корректными MIME-типами и без лишнего шума в консоли."""

    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".json": "application/manifest+json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".ico": "image/x-icon",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(APP_DIR), **kwargs)

    def end_headers(self):
        # Лёгкое кеширование отключено для локальной работы, чтобы обновления применялись сразу.
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def log_message(self, format, *args):
        # Показываем только ошибки, не засоряя терминал на слабых ПК.
        if args and str(args[1]).startswith(("4", "5")):
            super().log_message(format, *args)


class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def is_port_free(host: str, port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.3)
        return sock.connect_ex((host, port)) != 0


def find_port(preferred: int) -> int:
    if is_port_free(HOST, preferred):
        return preferred
    for candidate in range(preferred + 1, preferred + 20):
        if is_port_free(HOST, candidate):
            return candidate
    return 0


def main() -> None:
    preferred_port = DEFAULT_PORT
    if len(sys.argv) > 1:
        try:
            preferred_port = int(sys.argv[1])
        except ValueError:
            print(f"Неверный порт: {sys.argv[1]}. Использую {DEFAULT_PORT}.")

    port = find_port(preferred_port)
    no_browser = "--no-browser" in sys.argv

    try:
        server = ReusableTCPServer((HOST, port), QuietHandler)
    except OSError as exc:
        print(f"Не удалось запустить сервер: {exc}")
        sys.exit(1)

    actual_port = server.server_address[1]
    url = f"http://{HOST}:{actual_port}/index.html"

    print("=" * 52)
    print("  Sello — локальный сервер запущен")
    print(f"  Адрес: {url}")
    print("  Папка: " + str(APP_DIR))
    print("  Чтобы остановить: закройте окно или нажмите Ctrl+C")
    print("=" * 52)

    if not no_browser:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nСервер остановлен.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
