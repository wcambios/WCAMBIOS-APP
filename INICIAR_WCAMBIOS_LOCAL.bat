@echo off
title WCAMBIOS 2.0 - Entorno Local (API + Admin + Cliente)
cd /d "%~dp0"

echo ============================================================
echo   WCAMBIOS 2.0 - Iniciando Entorno Local Completo
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] No se encontro Node.js en el sistema.
  echo Instala Node.js LTS y vuelve a intentar.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] No se encontro npm en el sistema.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Instalando dependencias por primera vez...
  call npm install
  if errorlevel 1 (
    echo [ERROR] Fallo npm install.
    pause
    exit /b 1
  )
)

echo Iniciando API Worker (:8787), PWA Admin (:5174) y PWA Cliente (:5175)...
echo Para detener todos los servicios, presiona Ctrl + C.
echo.

call npm run dev

echo.
echo Los servidores locales se han detenido.
pause
