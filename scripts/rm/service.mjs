/**
 * Keeps the studio running: starts the built app on this computer only (127.0.0.1),
 * starts it again if it stops, and writes data/studio.log.
 *   node scripts/rm/service.mjs          run here
 *   node scripts/rm/service.mjs --stop   stop the running copy
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { at, DATA, port, portBusy, readEnv, ROOT, sleep, WIN } from './lib.mjs';

const PID = path.join(DATA, 'studio.pid'); const LOG = path.join(DATA, 'studio.log');
fs.mkdirSync(DATA, { recursive: true });
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const saved = () => { try { return Number(fs.readFileSync(PID, 'utf8')); } catch { return 0; } };

if (process.argv.includes('--stop')) {
  const pid = saved();
  // The port has to be ours too: Windows gives old process numbers to other programs.
  if (!pid || !alive(pid) || !(await portBusy())) { console.log('The studio is not running.'); fs.rmSync(PID, { force: true }); process.exit(0); }
  if (WIN) spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); else process.kill(pid, 'SIGTERM');
  for (let i = 0; i < 20 && (await portBusy()); i++) await sleep(300);
  fs.rmSync(PID, { force: true });
  console.log('The studio is stopped.'); process.exit(0);
}

if (await portBusy()) { console.log(`Port ${port()} is already in use, so the studio is probably running.`); process.exit(0); }
if (!fs.existsSync(at('.next', 'BUILD_ID'))) { console.error('Not built yet. Run: npm run rm:setup'); process.exit(1); }
if (fs.existsSync(LOG) && fs.statSync(LOG).size > 5_000_000) fs.renameSync(LOG, `${LOG}.old`);
fs.writeFileSync(PID, String(process.pid));
const log = (m) => fs.appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`);

let child = null; let stopping = false; let quick = 0;
const stop = () => { stopping = true; child?.kill(); setTimeout(() => process.exit(0), 4000).unref(); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
while (!stopping) {
  const t0 = Date.now();
  log(`start on http://127.0.0.1:${port()}`);
  const code = await new Promise((resolve) => {
    child = spawn(process.execPath, [at('node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', String(port())], { cwd: ROOT, windowsHide: true, env: { ...process.env, ...readEnv(), NODE_ENV: 'production', PORT: String(port()) }, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => fs.appendFileSync(LOG, d)); child.stderr.on('data', (d) => fs.appendFileSync(LOG, d));
    child.on('error', (e) => { log(e.message); resolve(1); }); child.on('close', (c) => resolve(c));
  });
  if (stopping) break;
  quick = Date.now() - t0 < 15_000 ? quick + 1 : 0;
  log(`stopped (${code})`);
  if (quick >= 5) { log('stopped five times in a row, giving up. Run: npm run rm:check'); break; }
  await sleep(1000 * 2 ** quick);
}
fs.rmSync(PID, { force: true });
