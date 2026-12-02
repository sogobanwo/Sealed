// One command for local development: rebuilds the web app on change and runs the Sealed server.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (args, name) => {
  const p = spawn(process.execPath, args, { cwd: root, stdio: 'inherit', env: process.env });
  p.on('exit', (code) => { console.log(`${name} exited (${code})`); process.exit(code ?? 1); });
  return p;
};
const web = run([join(root, 'apps/web/build.mjs'), '--watch'], 'web');
setTimeout(() => {
  const api = run(['--experimental-strip-types', '--no-warnings', '--watch', join(root, 'apps/server/src/server.ts')], 'server');
  process.on('SIGINT', () => { web.kill(); api.kill(); process.exit(0); });
}, 800);
