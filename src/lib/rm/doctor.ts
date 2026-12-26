/** What the studio needs on this computer, and whether it is there. Used by the settings page and by `npm run rm:check`. */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { FFMPEG, FFPROBE } from '../media/ffmpeg';
import { claudePath } from './claude';
import { hyperframes } from './render';
import { pythonPath } from './transcribe';
import { voiceInstalled } from './voice';
import { fromRoot } from '../root';

export interface Part { id: 'node' | 'ffmpeg' | 'browser' | 'claude' | 'speech' | 'voice' | 'disk' | 'phone'; ok: boolean; need: 'must' | 'nice'; detail: string }

const out = (cmd: string, args: string[], timeout = 20_000) => new Promise<string | null>((resolve) => {
  execFile(cmd, args, { timeout, windowsHide: true, encoding: 'utf8', maxBuffer: 8_000_000 }, (e, so, se) => resolve(e ? null : `${so}${se}`.trim()));
});

export function tailscaleBin(): string {
  const win = 'C:\\Program Files\\Tailscale\\tailscale.exe';
  return process.env.TAILSCALE_PATH || (process.platform === 'win32' && fs.existsSync(win) ? win : 'tailscale');
}
/** The private address of this computer in the owner's Tailscale network, once it is signed in and serving the studio. */
export async function phoneAddress(): Promise<{ installed: boolean; signedIn: boolean; serving: boolean; url: string | null }> {
  const none = { installed: false, signedIn: false, serving: false, url: null };
  const raw = await out(tailscaleBin(), ['status', '--json'], 8_000);
  if (!raw) { return { ...none, installed: (await out(tailscaleBin(), ['version'], 5_000)) !== null }; }
  try {
    const j = JSON.parse(raw) as { BackendState?: string; Self?: { DNSName?: string } };
    const name = j.Self?.DNSName?.replace(/\.$/, '');
    if (j.BackendState !== 'Running' || !name) return { ...none, installed: true };
    const serve = (await out(tailscaleBin(), ['serve', 'status', '--json'], 8_000)) ?? '';
    return { installed: true, signedIn: true, serving: serve.includes(`:${studioPort()}`), url: `https://${name}` };
  } catch { return { ...none, installed: true }; }
}
export const studioPort = () => Number(process.env.PORT || 3090);

/** Opens the studio to the owner's own devices only (Tailscale Serve, never Funnel). */
export async function servePhone(): Promise<string> {
  return new Promise((resolve, reject) => execFile(tailscaleBin(), ['serve', '--bg', `http://127.0.0.1:${studioPort()}`], { timeout: 30_000, windowsHide: true, encoding: 'utf8' }, (e, so, se) => {
    if (!e) return resolve(so);
    // The first time, Tailscale may print an address where the owner turns HTTPS on for the network.
    reject(new Error((`${se}${so}`.trim() || e.message).slice(0, 600)));
  }));
}

/** Sends the short recording in rm/samples through the whole speech recognition, model included. Null when it is not installed. */
export async function testSpeech(): Promise<{ ok: boolean; detail: string } | null> {
  const py = pythonPath();
  if (!py) return null;
  return new Promise((resolve) => execFile(py, ['-X', 'utf8', fromRoot('rm', 'python', 'transcribe.py'), '--test'], { timeout: 1_800_000, windowsHide: true, encoding: 'utf8', maxBuffer: 8_000_000 }, (e, so, se) => {
    if (e) return resolve({ ok: false, detail: (se.trim() || e.message).slice(0, 700) });
    try {
      const r = JSON.parse(so) as { device: string; words: unknown[]; note?: string };
      resolve({ ok: r.words.length > 0, detail: `${r.words.length} words heard, ran on the ${r.device === 'cuda' ? 'graphics card' : 'processor'}${r.note ? ` (${r.note.slice(0, 300)})` : ''}` });
    } catch { resolve({ ok: false, detail: `unreadable answer: ${so.slice(0, 300)}` }); }
  }));
}

export async function inspect(): Promise<Part[]> {
  const [ff, fp, browser, ph] = await Promise.all([
    out(FFMPEG, ['-hide_banner', '-version']), out(FFPROBE, ['-hide_banner', '-version']),
    hyperframes(['browser', 'path'], { timeoutMs: 40_000 }).then((r) => (r.code === 0 ? r.stdout.trim().split('\n').pop()!.trim() : null)).catch(() => null),
    phoneAddress(),
  ]);
  const claude = claudePath();
  const cv = claude ? await out(/\.cmd$/i.test(claude) ? process.env.ComSpec || 'cmd.exe' : claude, /\.cmd$/i.test(claude) ? ['/d', '/c', claude, '--version'] : ['--version']) : null;
  const py = pythonPath();
  const speech = py ? await out(py, ['-X', 'utf8', fromRoot('rm', 'python', 'transcribe.py'), '--check'], 60_000) : null;
  const [maj, min] = process.versions.node.split('.').map(Number);
  let free = 0;
  try { const s = fs.statfsSync(fromRoot()); free = (s.bavail * s.bsize) / 1e9; } catch { /* unknown */ }
  const browserOk = !!browser && fs.existsSync(browser);
  return [
    { id: 'node', need: 'must', ok: maj > 22 || (maj === 22 && min >= 19), detail: process.versions.node },
    { id: 'ffmpeg', need: 'must', ok: !!ff && !!fp, detail: ff?.match(/version (\S+)/)?.[1] ?? '' },
    { id: 'browser', need: 'must', ok: browserOk, detail: browserOk ? path.basename(browser!) : '' },
    { id: 'claude', need: 'nice', ok: !!cv, detail: cv?.split('\n')[0].slice(0, 60) ?? '' },
    { id: 'speech', need: 'nice', ok: !!speech, detail: speech?.split('\n').pop()?.slice(0, 160) ?? '' },
    { id: 'voice', need: 'nice', ok: voiceInstalled(), detail: voiceInstalled() ? 'BlueV3' : '' },
    { id: 'disk', need: 'must', ok: free === 0 || free > 2, detail: free ? `${free.toFixed(1)} GB` : '' },
    { id: 'phone', need: 'nice', ok: ph.serving, detail: ph.url ?? '' },
  ];
}
let cache: { at: number; parts: Promise<Part[]> } | null = null;
export function inspectCached(fresh = false): Promise<Part[]> {
  if (!cache || fresh || Date.now() - cache.at > 120_000) cache = { at: Date.now(), parts: inspect() };
  return cache.parts;
}
