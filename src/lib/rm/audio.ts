/** Voice clean-up, loudness, pauses and the music bed. FFmpeg only; nothing here costs money. */
import { FFMPEG, run } from '../media/ffmpeg';
import { synthesizeMusic, encodeWav, type SynthOptions } from '../audio/synth';
import fs from 'node:fs';

/** Phone recordings sound dull and quiet: cut rumble, add presence, compress, then level to -14.5 LUFS. Leading and trailing silence goes. */
const VOICE_CHAIN = [
  'highpass=f=90',
  'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-42dB:start_silence=0.12',
  'areverse', 'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-42dB:start_silence=0.35', 'areverse',
  'equalizer=f=3000:t=q:w=1.1:g=3',
  'acompressor=threshold=-24dB:ratio=3.5:attack=8:release=120:makeup=4dB',
  'loudnorm=I=-14.5:TP=-1.5:LRA=9',
].join(',');

export async function cleanVoice(input: string, output: string, signal?: AbortSignal, raw = false) {
  await run(FFMPEG, ['-y', '-v', 'error', '-i', input, '-vn', '-af', raw ? 'loudnorm=I=-14.5:TP=-1.5:LRA=9' : VOICE_CHAIN, '-ar', '48000', '-ac', '1', output], { timeoutMs: 300_000, signal });
}

export async function durationMs(file: string): Promise<number> {
  const { probe } = await import('../media/ffmpeg');
  return (await probe(file)).durationMs ?? 0;
}

/** The voiced parts of a recording (ms). */
export async function speechParts(file: string, total: number, minPauseSec = 0.28): Promise<Array<{ start: number; end: number }>> {
  const { stderr } = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-af', `silencedetect=noise=-34dB:d=${minPauseSec}`, '-f', 'null', '-'], { timeoutMs: 120_000 });
  const parts: Array<{ start: number; end: number }> = [];
  let cur = 0;
  for (const m of stderr.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    const t = Math.max(0, Math.round(parseFloat(m[2]) * 1000));
    if (m[1] === 'start') { if (t - cur > 80) parts.push({ start: cur, end: t }); cur = total; } else cur = t;
  }
  if (total - cur > 80) parts.push({ start: cur, end: total });
  return parts;
}

/** 30 loudness values a second, 0..1, for the sphere and the voice waves. */
export async function levels(file: string): Promise<number[]> {
  const rate = 12_000; const hop = rate / 30;
  const { stdout } = await run(FFMPEG, ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 's16le', '-'], { timeoutMs: 120_000 });
  const n = Math.floor(stdout.length / 2);
  const out: number[] = [];
  for (let i = 0; i < n; i += hop) {
    let s = 0; const e = Math.min(n, i + hop);
    for (let k = i; k < e; k++) { const v = stdout.readInt16LE(k * 2) / 32768; s += v * v; }
    out.push(Math.sqrt(s / (e - i)));
  }
  const top = [...out].sort((a, b) => a - b)[Math.floor(out.length * 0.95)] || 1;
  let env = 0;
  return out.map((v) => { const x = Math.min(1, v / top); env = x > env ? env + (x - env) * 0.6 : env + (x - env) * 0.25; return env; });
}

export interface Loudness { lufs: number; peak: number }
export async function loudness(file: string): Promise<Loudness | null> {
  const { stderr } = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { timeoutMs: 180_000 });
  const tail = stderr.slice(stderr.lastIndexOf('Summary:'));
  const i = tail.match(/I:\s+(-?[\d.]+) LUFS/); const p = tail.match(/Peak:\s+(-?[\d.]+) dBFS/);
  return i ? { lufs: parseFloat(i[1]), peak: p ? parseFloat(p[1]) : 0 } : null;
}

export function musicBed(file: string, durationMs: number, mood: SynthOptions['mood'], seed: number, bpm = 104) {
  const m = synthesizeMusic({ mood, bpm, durationMs: durationMs + 400, seed });
  fs.writeFileSync(file, encodeWav(m.samples, m.sampleRate));
}

/** Final pass: picture untouched, sound levelled for the networks, moov atom first so phones start at once. */
/** `pack`: a picture where everything moves comes out twice as large as it has to be, so it is written again at a size that is fit to upload. */
export async function master(input: string, output: string, target = -14.5, signal?: AbortSignal, pack = false) {
  await run(FFMPEG, ['-y', '-v', 'error', '-i', input, '-map', '0:v:0', '-map', '0:a:0', ...(pack ? ['-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p'] : ['-c:v', 'copy']), '-af', `loudnorm=I=${target}:TP=-1.5:LRA=11,aresample=48000`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', output], { timeoutMs: pack ? 1_800_000 : 600_000, signal });
}
