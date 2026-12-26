/** Automatic checks on a finished short. Errors block the "ready" state; warnings are shown next to the player. */
import { FFMPEG, probe, run } from '../media/ffmpeg';
import { loudness } from './audio';
import type { CheckFinding } from './render';
import type { Caption } from './captions';
import type { QaCheck, Script, Timing } from './types';

export async function qualityChecks(o: { video: string; script: Script; timing: Timing; captions: Caption[]; layout: { ok: boolean; findings: CheckFinding[] } | null; hasVoice: boolean }): Promise<QaCheck[]> {
  const out: QaCheck[] = [];
  const add = (id: string, ok: boolean, level: QaCheck['level'], detail?: string) => out.push({ id, ok, level, detail });
  const p = await probe(o.video);
  add('size', p.width === 1080 && p.height === 1920, 'error', `${p.width}×${p.height}`);
  add('duration', Math.abs((p.durationMs ?? 0) - o.timing.durationMs) < 250, 'error', `${((p.durationMs ?? 0) / 1000).toFixed(1)}s`);
  add('length', o.timing.durationMs >= 12_000 && o.timing.durationMs <= 90_000, 'warn', `${(o.timing.durationMs / 1000).toFixed(0)}s`);
  const l = p.hasAudio ? await loudness(o.video) : null;
  add('sound', !!l && l.lufs > -19 && l.lufs < -11 && l.peak <= 0, l ? 'warn' : 'error', l ? `${l.lufs.toFixed(1)} LUFS` : 'no audio');
  const { stderr } = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', o.video, '-an', '-vf', 'scale=180:-2,blackdetect=d=0.1:pix_th=0.06', '-f', 'null', '-'], { timeoutMs: 300_000 });
  add('black', !/black_start/.test(stderr), 'error');
  if (o.layout) {
    const text = o.layout.findings.filter((f) => f.severity === 'error' && /overflow|clip|occlu|overlap|container/i.test(`${f.code} ${f.message}`));
    add('layout', text.length === 0, 'warn', text.slice(0, 3).map((f) => `${f.time !== undefined ? `${f.time.toFixed(1)}s ` : ''}${f.message}`.slice(0, 160)).join(' | ') || undefined);
  }
  const fast = o.captions.filter((c) => c.words.reduce((n, w) => n + w.text.length, 0) / Math.max(0.2, (c.end - c.start) / 1000) > 30);
  add('captions', fast.length === 0, 'warn', fast.length ? fast.slice(0, 3).map((c) => c.words.map((w) => w.text).join(' ')).join(' | ') : undefined);
  if (o.hasVoice) {
    add('timing', o.timing.source === 'whisper' || o.timing.source === 'provider', 'warn', o.timing.source);
    if (o.timing.match !== undefined) add('match', o.timing.match >= 0.75, 'warn', `${Math.round(o.timing.match * 100)}%`);
  }
  add('sources', o.script.sources.length > 0 || o.script.warnings.length === 0, 'warn', o.script.warnings[0]);
  return out;
}
