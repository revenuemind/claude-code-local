/** Starts the studio in the background if needed and opens it in the browser. `--quiet` only starts it (used at Windows sign-in). */
import { spawn } from 'node:child_process';
import { accessKey, address, at, healthy, ROOT, sleep, WIN } from './lib.mjs';

if (!(await healthy())) {
  spawn(process.execPath, [at('scripts', 'rm', 'service.mjs')], { cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true }).unref();
  for (let i = 0; i < 60 && !(await healthy()); i++) await sleep(1000);
}
if (!(await healthy())) { console.error('The studio did not start. See data/studio.log, or run: npm run rm:check'); process.exit(1); }
if (process.argv.includes('--quiet')) { console.log(`The studio is running on ${address()}`); process.exit(0); }
// The key sits after the # sign, so it never reaches a server log.
const url = `${address()}/enter#${accessKey()}`;
const [cmd, args] = WIN ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
const p = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
p.on('error', () => console.log(`Open ${address()}/enter in the browser.`)); p.unref();
await sleep(500); process.exit(0);
