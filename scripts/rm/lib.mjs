/** Shared by the install, start and check scripts. Plain Node, no packages, so it runs before `npm ci`. */
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const WIN = process.platform === 'win32';
export const ENV_FILE = path.join(ROOT, '.env.local');
export const DATA = path.join(ROOT, 'data');
export const at = (...p) => path.join(ROOT, ...p);

export function readEnv() {
  if (!fs.existsSync(ENV_FILE)) return {};
  return Object.fromEntries(fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/).flatMap((l) => { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/); return m ? [[m[1], m[2].replace(/^(['"])(.*)\1$/, '$2')]] : []; }));
}
/** Adds or changes values and leaves every other line of the file as it is. */
export function writeEnv(values) {
  let lines = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/) : ['# Made by scripts/rm/setup.mjs. Stays on this computer and never goes to git.'];
  for (const [k, v] of Object.entries(values)) {
    const line = `${k}='${v}'`; const i = lines.findIndex((l) => l.trim().startsWith(`${k}=`));
    if (i >= 0) lines[i] = line; else lines.push(line);
  }
  lines = lines.filter((l, i) => l || i < lines.length - 1);
  fs.writeFileSync(ENV_FILE, `${lines.join('\n')}\n`);
}
export const port = () => Number(process.env.PORT || readEnv().PORT || 3090);
export const address = () => `http://localhost:${port()}`;

export function accessKey() {
  const f = path.join(DATA, 'access-key.txt');
  if (fs.existsSync(f)) { const k = fs.readFileSync(f, 'utf8').trim(); if (k.length >= 32) return k; }
  const k = crypto.randomBytes(32).toString('base64url');
  fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(f, `${k}\n`, { mode: 0o600 });
  return k;
}

/** Full path of a program, from PATH, from the usual winget places, or null. */
export function findProgram(name) {
  try { const p = execFileSync(WIN ? 'where' : 'which', [name], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/)[0].trim(); if (p && fs.existsSync(p)) return p; } catch { /* look further */ }
  if (!WIN) return null;
  const local = process.env.LOCALAPPDATA ?? '';
  const link = path.join(local, 'Microsoft', 'WinGet', 'Links', `${name}.exe`);
  if (fs.existsSync(link)) return link;
  const pk = path.join(local, 'Microsoft', 'WinGet', 'Packages');
  if (fs.existsSync(pk)) for (const d of fs.readdirSync(pk).filter((x) => /ffmpeg/i.test(x))) for (const s of fs.readdirSync(path.join(pk, d))) { const f = path.join(pk, d, s, 'bin', `${name}.exe`); if (fs.existsSync(f)) return f; }
  return null;
}
export const run = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', windowsHide: true, ...o }); return !r.error && r.status === 0; };
export const read = (cmd, args) => { const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 60_000 }); return !r.error && r.status === 0 ? `${r.stdout}${r.stderr}`.trim() : null; };

export const portBusy = () => new Promise((resolve) => { const s = net.connect(port(), '127.0.0.1'); const end = (v) => { s.destroy(); resolve(v); }; s.on('connect', () => end(true)); s.on('error', () => end(false)); s.setTimeout(1500, () => end(false)); });
export async function healthy() { try { const r = await fetch(`http://127.0.0.1:${port()}/api/health`, { signal: AbortSignal.timeout(4000) }); return r.ok; } catch { return false; } }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
