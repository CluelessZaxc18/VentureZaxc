import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5173;

function lanIP() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const a of nets[name] || []) {
      if (a.family === 'IPv4' && !a.internal) return a.address;
    }
  }
  return '127.0.0.1';
}

const ip = lanIP();
console.log('');
console.log('  VentureZaxc - phone test (same Wi-Fi)');
console.log('  http://' + ip + ':' + PORT + '/');
console.log('  inspector: http://' + ip + ':' + PORT + '/?inspector');
console.log('');

const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const child = spawn(process.execPath, [viteBin, '--host', '0.0.0.0', '--port', String(PORT)], {
  cwd: ROOT,
  stdio: 'inherit',
});
child.on('exit', (code) => process.exit(code ?? 0));
