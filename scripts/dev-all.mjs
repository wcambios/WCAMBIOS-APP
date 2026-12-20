import { execSync, spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function releaseStaleWcambiostPorts() {
  if (process.platform !== 'win32') return;
  try {
    execSync(
      'powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8787,9229,5174,5175 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { & taskkill /PID $_ /T /F 2>$null | Out-Null }; Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { ($_.Name -eq \'workerd.exe\' -or $_.CommandLine -like \'*wrangler*8787*\') -and $_.CommandLine -like \'*wcambios-app*\' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"',
      { stdio: 'ignore' },
    );
  } catch {
    // Ignorar si no había procesos previos ocupando esos puertos
  }
}

releaseStaleWcambiostPorts();

function getLanIPv4() {
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    for (const info of entries || []) {
      if (info.family === 'IPv4' && !info.internal && !info.address.startsWith('169.254.')) {
        return info.address;
      }
    }
  }
  return 'localhost';
}

const SERVICES = [
  { name: 'API', cwd: path.join(ROOT, 'apps', 'api'), cmd: 'npx wrangler dev --port 8787 --inspector-port 0' },
  { name: 'CLIENTE', cwd: ROOT, cmd: 'npm run dev -w @wcambios/cliente' },
  { name: 'ADMIN', cwd: ROOT, cmd: 'npm run dev -w @wcambios/admin' },
];

const cleanEnv = { ...process.env };
delete cleanEnv.http_proxy;
delete cleanEnv.https_proxy;
delete cleanEnv.HTTP_PROXY;
delete cleanEnv.HTTPS_PROXY;

const children = [];

for (const svc of SERVICES) {
  const child = spawn(svc.cmd, {
    cwd: svc.cwd,
    env: cleanEnv,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);

  const prefix = (stream, chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.trim()) stream.write(`[${svc.name}] ${line}\n`);
    }
  };

  child.stdout.on('data', (d) => prefix(process.stdout, d));
  child.stderr.on('data', (d) => prefix(process.stderr, d));
  child.on('exit', (code) => {
    console.log(`[${svc.name}] detenido (código ${code ?? 0})`);
  });
}

const lanIp = getLanIPv4();
console.log(`\n=== WCAMBIOS 2.0 Dev Servers (Wi-Fi IP: ${lanIp}) ===`);
console.log(`Admin   (Laptop): http://localhost:5174  |  Móvil: http://${lanIp}:5174`);
console.log(`Cliente (Laptop): http://localhost:5175  |  Móvil: http://${lanIp}:5175`);
console.log(`API Worker      : http://127.0.0.1:8787\n`);

function shutdown() {
  for (const child of children) {
    if (!child.pid || child.killed) continue;
    if (process.platform === 'win32') {
      try {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } catch {
        child.kill();
      }
    } else {
      child.kill();
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
