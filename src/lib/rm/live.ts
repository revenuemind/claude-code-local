/**
 * What is happening inside a running build, for the small screen in the dashboard.
 * Kept in memory only. The one picture on disk sits in the build's temp folder, is
 * overwritten in place and goes away with it.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FFMPEG, run } from '../media/ffmpeg';

export interface LiveScene { heading: string; text?: string }
export interface LiveView {
  /** Changes when there is a newer picture. Null until the first one. */
  shot: number | null;
  frame: number; frames: number; secondsLeft: number | null;
  /** The scene being filmed, counted from 1. */
  scene: number | null; scenes: LiveScene[];
  /** What the writer is doing: searching the web, reading a page, writing. */
  doing: { kind: 'search' | 'read' | 'write'; text: string } | null;
}
interface Live { file?: string; frame: number; frames: number; from?: { frame: number; at: number }; ends: number[]; scenes: LiveScene[]; doing: LiveView['doing']; small?: { shot: number; data: Promise<Buffer> } }

// The job runner and the pages are bundled apart, so the shared state hangs on globalThis.
const g = globalThis as unknown as { __rmLive?: Map<string, Live> };
const all = (g.__rmLive ??= new Map());

export const startLive = (id: string) => { all.set(id, { frame: 0, frames: 0, ends: [], scenes: [], doing: null }); };
export const endLive = (id: string) => { all.delete(id); };
export function setLive(id: string, patch: Partial<Pick<Live, 'file' | 'ends' | 'scenes' | 'doing'>>) { const l = all.get(id); if (l) Object.assign(l, patch); }
export function setFrame(id: string, frame: number, frames: number) {
  const l = all.get(id); if (!l) return;
  l.frame = frame; l.frames = frames;
  if (!l.from || frame < l.from.frame) l.from = { frame, at: Date.now() };
}

const shotOf = (l: Live) => { try { return l.file ? Math.round(fs.statSync(l.file).mtimeMs) : null; } catch { return null; } };

export function liveView(id: string, now = Date.now()): LiveView | null {
  const l = all.get(id); if (!l) return null;
  const shot = shotOf(l);
  const done = l.from ? l.frame - l.from.frame : 0;
  // The first frames are slower than the rest, so no estimate before there is something to measure.
  const left = l.from && done >= 60 && now - l.from.at > 4_000 ? Math.round(((l.frames - l.frame) * (now - l.from.at)) / done / 1000) : null;
  const ms = (l.frame / 30) * 1000;
  const at = l.frame && l.ends.length ? l.ends.findIndex((e: number) => ms <= e) : -1;
  return { shot, frame: l.frame, frames: l.frames, secondsLeft: left, scene: l.frame && l.ends.length ? (at < 0 ? l.ends.length : at + 1) : null, scenes: l.scenes, doing: l.doing };
}

/** The newest picture at phone size. Made only when someone is looking, once for each picture. */
export async function liveShot(id: string): Promise<Buffer | null> {
  const l = all.get(id); const shot = l && shotOf(l);
  if (!l?.file || !shot) return null;
  if (l.small?.shot !== shot) {
    const file = l.file; const to = path.join(path.dirname(file), 'live-small.jpg'); const before = l.small?.data;
    l.small = { shot, data: (async () => {
      await before?.catch(() => {});
      await run(FFMPEG, ['-y', '-v', 'error', '-threads', '1', '-i', file, '-vf', 'scale=540:-2', '-q:v', '5', to], { timeoutMs: 15_000 });
      return fs.promises.readFile(to);
    })() };
  }
  const mine = l.small;
  try { return await mine.data; } catch { if (l.small === mine) l.small = undefined; return null; }
}

/**
 * A computer that went down in the middle of a build leaves the build's temp folder behind, a few
 * hundred megabytes. The next start removes the ones whose program is gone. Only folders with our mark.
 */
export function clearDeadWork(tmp = os.tmpdir()): number {
  let n = 0;
  for (const d of fs.readdirSync(tmp).filter((x) => /^rm-studio-.{6}$/.test(x))) {
    try {
      const dir = path.join(tmp, d); const pid = Number(fs.readFileSync(path.join(dir, 'owner.pid'), 'utf8'));
      if (!pid || pid === process.pid) continue;
      try { process.kill(pid, 0); continue; } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ESRCH') continue; }
      fs.rmSync(dir, { recursive: true, force: true }); n++;
    } catch { /* no mark: not ours to remove */ }
  }
  return n;
}

/** The scenes that can already be read in a half-written script. */
export function scenesSoFar(text: string): LiveScene[] {
  const out: LiveScene[] = [];
  const from = text.indexOf('"scenes"'); if (from < 0) return out;
  for (const m of text.slice(from).matchAll(/"(heading|narration)"\s*:\s*"((?:[^"\\]|\\.)*)("?)/g)) {
    let v = m[2].replace(/\\u?[0-9a-fA-F]{0,3}$/, (x) => (m[3] ? x : ''));
    try { v = JSON.parse(`"${v}"`) as string; } catch { continue; }
    if (m[1] === 'heading') out.push({ heading: v }); else if (out.length) out[out.length - 1].text = v;
  }
  return out.slice(0, 20);
}
