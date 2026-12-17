@echo off
title Campamento 2026 - Bot WhatsApp
color 2F
echo.
echo  ========================================================
echo    CAMPAMENTO 2026 - Bot de WhatsApp
echo  ========================================================
echo.

cd /d "%~dp0"

:: Verificar Node.js
node --version >nul 2>&1
if %errorlevel% neq 0 (
  echo  ERROR: Node.js no esta instalado.
  echo  Descargalo gratis en: https://nodejs.org
  pause
  exit
)

:: Instalar dependencias si no existen
if not exist "node_modules" (
  echo  Instalando dependencias (solo la primera vez, puede tardar 1-2 min)...
  npm install
  echo.
)

echo  Iniciando bot...
echo  - Espera el codigo QR en pantalla
echo  - Abre WhatsApp en tu celular
echo  - Ve a: Configuracion > Dispositivos vinculados > Vincular dispositivo
echo  - Escanea el codigo QR
echo.
echo  El bot se conecta una sola vez. La proxima vez no pedira QR.
echo  ========================================================
echo.

node bot.js

pause

