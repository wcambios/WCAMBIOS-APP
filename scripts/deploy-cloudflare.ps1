$ErrorActionPreference = 'Stop'

$RootDir = Split-Path -Parent $PSScriptRoot
$ApiDir = Join-Path $RootDir 'apps\api'
$DevVarsPath = Join-Path $ApiDir '.dev.vars'
$ApiUrl = 'https://wcambios-api.wcambios.workers.dev'

Write-Host '=== 1. Verificando sesion Wrangler ===' -ForegroundColor Cyan
Push-Location $ApiDir
npx wrangler whoami 2>$null
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Abriendo wrangler login en tu navegador...' -ForegroundColor Yellow
  npx wrangler login
  if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
}

Write-Host '=== 2. Desplegando Worker wcambios-api ===' -ForegroundColor Cyan
npx wrangler deploy
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

if (Test-Path $DevVarsPath) {
  Write-Host '=== 3. Cargando secretos en wcambios-api ===' -ForegroundColor Cyan
  Get-Content $DevVarsPath | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith('#') -and $line.Contains('=')) {
      $parts = $line.Split('=', 2)
      $key = $parts[0].Trim()
      $val = $parts[1].Trim()
      $val | npx wrangler secret put $key
      if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
    }
  }
} else {
  Write-Host 'AVISO: No se encontro apps/api/.dev.vars; omitiendo secretos.' -ForegroundColor Yellow
}
Pop-Location

Write-Host '=== 4. Compilando PWAs Cliente y Admin ===' -ForegroundColor Cyan
Push-Location $RootDir
$env:VITE_API_URL = $ApiUrl
npm run build -w @wcambios/cliente
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
npm run build -w @wcambios/admin
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host '=== 5. Publicando Cloudflare Pages ===' -ForegroundColor Cyan
npx wrangler pages deploy 'apps/cliente/dist' --project-name wcambios-cliente --branch main
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
npx wrangler pages deploy 'apps/admin/dist' --project-name wcambios-admin --branch main
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host ''
Write-Host '=== DESPLIEGUE COMPLETADO ===' -ForegroundColor Green
Write-Host "API Worker : $ApiUrl"
Write-Host 'PWA Cliente: https://wcambios-cliente.pages.dev'
Write-Host 'PWA Admin  : https://wcambios-admin.pages.dev'
