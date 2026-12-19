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

echo Liberando puertos previos de WCAMBIOS ^(8787, 9229, 5174, 5175^)...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8787,9229,5174,5175 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { & taskkill /PID $_ /T /F 2>$null | Out-Null }; Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { ($_.Name -eq 'workerd.exe' -or $_.CommandLine -like '*wrangler*8787*') -and $_.CommandLine -like '*wcambios-app*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>nul
timeout /t 1 /nobreak >nul

echo Iniciando API Worker (:8787), PWA Admin (:5174) y PWA Cliente (:5175)...
echo Para detener todos los servicios, presiona Ctrl + C.
echo.

call npm run dev

echo.
echo Los servidores locales se han detenido.
pause
