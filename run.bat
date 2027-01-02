@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

title Sello
set "APP_DIR=%~dp0"
set "INDEX_FILE=%APP_DIR%index.html"
set "APP_URL=file:///%INDEX_FILE:\=/%"

:: Ищем Chrome или Edge для запуска в чистом режиме окна (--app) без вкладок и адресной строки
set "BROWSER="

for %%P in (
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
  "%LocalAppData%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
) do (
  if not defined BROWSER (
    if exist %%P set "BROWSER=%%~P"
  )
)

if defined BROWSER (
  start "" "%BROWSER%" --app="%APP_URL%" --window-size=1280,760 --disable-extensions --no-first-run
  exit /b 0
)

:: Если Chrome/Edge не найдены — пробуем запустить встроенный Python-сервер
where python >nul 2>nul
if %errorlevel%==0 (
  python "%APP_DIR%server.py"
  exit /b 0
)

where py >nul 2>nul
if %errorlevel%==0 (
  py -3 "%APP_DIR%server.py"
  exit /b 0
)

:: Запасной вариант: открыть index.html в браузере по умолчанию (работает на любом ПК)
start "" "%INDEX_FILE%"
exit /b 0
