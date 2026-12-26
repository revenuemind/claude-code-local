/** Runs the HyperFrames CLI that is installed with the app. Paths go in as arguments, so spaces in the folder name are safe. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { fromRoot } from '../root';

const CLI = () => fromRoot('node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');

export interface HfResult { code: number; stdout: string; stderr: string }

export function hyperframes(args: string[], opts: { cwd?: string; signal?: AbortSignal; timeoutMs?: number; onLine?: (l: string) => void; livePicture?: string } = {}): Promise<HfResult> {
  return new Promise((resolve, reject) => {
    const tap = fromRoot('rm', 'live-tap.mjs');
    const live = opts.livePicture && process.env.RM_LIVE !== 'false' && fs.existsSync(tap) ? opts.livePicture : undefined;
    const p = spawn(process.execPath, [...(live ? ['--import', pathToFileURL(tap).href] : []), CLI(), ...args], {
      cwd: opts.cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NO_COLOR: '1', CI: '1', HYPERFRAMES_NO_UPDATE_CHECK: '1', HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1', ...(live ? { RM_LIVE_FRAME: live } : {}) },
    });
    let stdout = ''; let stderr = '';
    const feed = (d: Buffer, err: boolean) => {
      const s = d.toString();
      if (err) stderr = (stderr + s).slice(-60_000); else stdout = (stdout + s).slice(-2_000_000);
      for (const l of s.split(/[\r\n]+/)) if (l.trim()) opts.onLine?.(l.trim());
    };
    p.stdout.on('data', (d) => feed(d, false));
    p.stderr.on('data', (d) => feed(d, true));
    const kill = () => { if (process.platform === 'win32' && p.pid) spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }); else p.kill('SIGKILL'); };
    const timer = opts.timeoutMs ? setTimeout(kill, opts.timeoutMs) : null;
    opts.signal?.addEventListener('abort', kill, { once: true });
    p.on('error', reject);
    p.on('close', (code) => { if (timer) clearTimeout(timer); opts.signal?.removeEventListener('abort', kill); resolve({ code: code ?? 1, stdout, stderr }); });
  });
}

export async function renderProject(dir: string, output: string, o: { quality?: 'draft' | 'looks' | 'delivery'; signal?: AbortSignal; onProgress?: (p: number) => void; livePicture?: string; onFrame?: (done: number, total: number) => void } = {}) {
  const args = ['render', dir, '--output', output, '--quality', o.quality ?? 'looks', '--fps', '30'];
  if (process.env.RM_RENDER_WORKERS) args.push('--workers', process.env.RM_RENDER_WORKERS);
  if (process.env.RM_GPU_ENCODE === 'true') args.push('--gpu');
  const res = await hyperframes(args, {
    signal: o.signal, timeoutMs: 60 * 60_000, livePicture: o.livePicture,
    onLine: (l) => { const f = l.match(/^@hf-progress .*"code":"capture".*?"done":(\d+),"total":(\d+)/); if (f) o.onFrame?.(Number(f[1]), Number(f[2])); const m = l.match(/(\d{1,3})\s?%/); if (m) o.onProgress?.(Math.min(1, Number(m[1]) / 100)); },
  });
  if (res.code !== 0) throw new Error(`HyperFrames render failed: ${(res.stderr || res.stdout).split('\n').filter((l) => l.trim()).slice(-12).join('\n')}`);
}

export interface CheckFinding { severity: string; code: string; message: string; time?: number; selector?: string }
export async function checkProject(dir: string, signal?: AbortSignal): Promise<{ ok: boolean; findings: CheckFinding[]; raw: string }> {
  const res = await hyperframes(['check', dir, '--json'], { signal, timeoutMs: 6 * 60_000 });
  try {
    const j = JSON.parse(res.stdout.slice(res.stdout.indexOf('{'))) as Record<string, unknown>;
    const findings: CheckFinding[] = [];
    const walk = (x: unknown) => {
      if (Array.isArray(x)) return x.forEach(walk);
      if (!x || typeof x !== 'object') return;
      const f = x as Record<string, unknown>;
      if (typeof f.severity === 'string' && typeof f.message === 'string') findings.push({ severity: f.severity, code: String(f.code ?? f.rule ?? ''), message: f.message, time: typeof f.time === 'number' ? f.time : undefined, selector: typeof f.selector === 'string' ? f.selector : undefined });
      else Object.values(f).forEach(walk);
    };
    walk(j);
    return { ok: res.code === 0, findings, raw: res.stdout };
  } catch { return { ok: res.code === 0, findings: [], raw: res.stdout + res.stderr }; }
}
