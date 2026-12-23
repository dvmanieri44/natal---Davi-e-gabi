@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Instale o Node.js para abrir o Estudio Movimento.
  pause
  exit /b 1
)
if not exist "node_modules\@napi-rs\canvas" (
  call npm ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node server.mjs --abrir
if errorlevel 1 pause
