/**
 * The narration voice that costs nothing: BlueV3 on this computer, or a voice program that already runs here
 * (VoiceStudio and others that answer like the OpenAI speech API). Each sentence is read on its own, so the
 * studio knows exactly when it starts and ends.
 */
import fs from 'node:fs';
import path from 'node:path';
import { encodeWav } from '../audio/synth';
import { FFMPEG, run } from '../media/ffmpeg';
import { fromRoot } from '../root';
import { alignWords, spread } from './align';
import type { RmSettings } from './settings';
import { wordsOf, type Script, type Word } from './types';

export const VOICES = { daniel: 'm', adam: 'm', david: 'm', jonathan: 'm', ethan: 'm', michael: 'm', ariel: 'm', noa: 'f', maya: 'f', lily: 'f', tamar: 'f', shira: 'f', yael: 'f', emma: 'f', sara: 'f' } as const;
export type VoiceName = keyof typeof VOICES;
export const VOICE_NAMES = Object.keys(VOICES) as [VoiceName, ...VoiceName[]];
/** The licence of the voice asks for this, and so do the networks. */
export const AI_VOICE = { he: 'הקריינות בסרטון נוצרה בבינה מלאכותית.', en: 'The narration in this video was made with AI.' } as const;

const RATE = 48_000;
const speaker = () => fromRoot('rm', 'python', 'speak.py');
const voiceHome = () => process.env.RM_VOICE_DIR || fromRoot('data', 'models', 'blue-v3');
export function voicePython(): string | null {
  return ([process.env.RM_VOICE_PYTHON, fromRoot('.venv-voice', 'Scripts', 'python.exe'), fromRoot('.venv-voice', 'bin', 'python')].filter(Boolean) as string[]).find((p) => fs.existsSync(p)) ?? null;
}
let wanted: Array<{ to: string; bytes: number }> | null = null;
export function voiceInstalled(): boolean {
  if (!voicePython()) return false;
  wanted ??= (JSON.parse(fs.readFileSync(fromRoot('rm', 'python', 'voice-files.json'), 'utf8')) as { files: Array<{ to: string; bytes: number }> }).files;
  return wanted.every((f) => { try { return fs.statSync(path.join(voiceHome(), ...f.to.split('/'))).size === f.bytes; } catch { return false; } });
}
/** Only a program on this same computer: the text of a video is not sent anywhere else. */
export function localServer(url: string): URL | null {
  try { const u = new URL(url); return u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) && !u.username && !u.password ? u : null; } catch { return null; }
}
export const voiceReady = (s: Pick<RmSettings, 'voiceEngine' | 'voiceServer' | 'serverVoice'>) => (s.voiceEngine === 'server' ? !!localServer(s.voiceServer) && !!s.serverVoice : voiceInstalled());

/** Sentences of a narration. A dot inside a number or a name does not end one. */
export function sentences(text: string): string[] {
  const out: string[] = []; let cur: string[] = [];
  for (const w of wordsOf(text)) { cur.push(w); if (/[.!?…]["”']?$/.test(w) && cur.length > 1) { out.push(cur.join(' ')); cur = []; } }
  if (cur.length) { if (cur.length < 2 && out.length) out[out.length - 1] += ` ${cur.join(' ')}`; else out.push(cur.join(' ')); }
  return out;
}
/** Latin words inside a Hebrew sentence are read by the English rules. A code like GPT-4 is left for the voice to spell. */
export function forVoice(text: string, language: 'he' | 'en'): string {
  const plain = text.replace(/[<>【】]/g, ' ').replace(/\s+/g, ' ').trim();
  if (language !== 'he') return plain;
  return plain.replace(/(?<![A-Za-z0-9_])[A-Za-z]+(?:['’&.-][A-Za-z]+)*(?: [A-Za-z]+(?:['’&.-][A-Za-z]+)*)*(?![A-Za-z0-9_]|-\d)/g, '<en>$&</en>');
}

export interface Part { scene: number; text: string }
export const partsOf = (s: Script): Part[] => s.scenes.flatMap((x, scene) => sentences(x.narration).map((text) => ({ scene, text })));

/** Sound of one file as numbers, without the silence at its ends. */
async function samplesOf(file: string, signal?: AbortSignal): Promise<Float32Array> {
  const { stdout } = await run(FFMPEG, ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], { timeoutMs: 120_000, signal });
  const n = Math.floor(stdout.length / 2); const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = stdout.readInt16LE(i * 2) / 32768;
  let a = 0; let b = n - 1; while (a < n && Math.abs(x[a]) < 0.006) a++; while (b > a && Math.abs(x[b]) < 0.006) b--;
  if (b - a < RATE * 0.12) throw new Error('voice: a sentence came out silent');
  return x.slice(Math.max(0, a - RATE * 0.02), Math.min(n, b + RATE * 0.06));
}

export interface SpeakOptions { settings: Pick<RmSettings, 'voiceEngine' | 'voiceName' | 'voiceSpeed' | 'voiceServer' | 'serverVoice'>; language: 'he' | 'en'; work: string; signal?: AbortSignal }
/** Reads the parts into one file per part. */
async function read(texts: string[], o: SpeakOptions): Promise<string[]> {
  const out = path.join(o.work, 'parts'); fs.mkdirSync(out, { recursive: true }); const s = o.settings;
  if (s.voiceEngine === 'server') {
    const base = localServer(s.voiceServer); if (!base) throw new Error('voice: the voice program has to run on this computer');
    const files: string[] = [];
    for (const [i, input] of texts.entries()) {
      const r = await fetch(`${base.href.replace(/\/$/, '')}/audio/speech`, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'tts-1', voice: s.serverVoice, input, response_format: 'wav', speed: s.voiceSpeed, language: o.language }), signal: AbortSignal.any([AbortSignal.timeout(600_000), ...(o.signal ? [o.signal] : [])]) })
        .catch((e: Error) => { throw new Error(`voice_off: ${e.message}`); });
      if (!r.ok) throw new Error(`voice: the voice program answered ${r.status} ${(await r.text()).slice(0, 300)}`);
      const f = path.join(out, `${i}.audio`); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); files.push(f);
    }
    return files;
  }
  const py = voicePython(); if (!py || !voiceInstalled()) throw new Error('no_voice: the narration voice is not installed on this computer');
  const job = path.join(o.work, 'voice.json'); fs.writeFileSync(job, JSON.stringify({ voice: s.voiceName, speed: s.voiceSpeed, language: o.language, parts: texts.map((t) => forVoice(t, o.language)), out }));
  await run(py, ['-X', 'utf8', speaker(), job], { timeoutMs: 20 * 60_000, signal: o.signal });
  return texts.map((_, i) => path.join(out, `${i}.wav`));
}

export interface Narration { file: string; words: Word[]; durationMs: number }
/** The whole script as one recording, with a breath after a sentence and a longer one between scenes. */
export async function narrate(script: Script, o: SpeakOptions): Promise<Narration> {
  const parts = partsOf(script); const files = await read(parts.map((p) => p.text), o);
  const pieces: Array<{ at: number; x: Float32Array }> = []; const words: Word[] = []; let t = Math.round(RATE * 0.12);
  for (const [i, f] of files.entries()) {
    const x = await samplesOf(f, o.signal); pieces.push({ at: t, x });
    words.push(...spread(wordsOf(parts[i].text), ((t + RATE * 0.02) / RATE) * 1000, ((t + x.length - RATE * 0.05) / RATE) * 1000));
    t += x.length + Math.round(RATE * (parts[i + 1]?.scene !== parts[i].scene ? 0.3 : 0.16));
  }
  const all = new Float32Array(t); for (const p of pieces) all.set(p.x, p.at);
  const file = path.join(o.work, 'narration.wav'); fs.writeFileSync(file, encodeWav(all, RATE, 1));
  return { file, words, durationMs: Math.round((t / RATE) * 1000) };
}

/** One sentence, for choosing a voice. */
export async function sample(text: string, o: SpeakOptions): Promise<Buffer> {
  const x = await samplesOf((await read([text], o))[0], o.signal); return encodeWav(x, RATE, 1);
}

/**
 * The owner cannot hear a Hebrew mistake by reading, so the speech recognition listens to the finished voice.
 * Its word times replace the estimated ones where it heard the word inside the right sentence, and words that it
 * did not recognize are listed. Numbers and Latin words are left out: they are often written another way.
 */
export function checkVoice(script: Script, words: Word[], heard: Word[]): { words: Word[]; unclear: string[]; match: number } {
  const { map, match } = alignWords(words.map((w) => w.text), heard.map((w) => w.text));
  const unclear = new Set<string>();
  const out = words.map((w, i) => {
    const h = map[i] >= 0 ? heard[map[i]] : null;
    if (!h) { const bare = w.text.replace(/[^\p{L}\p{N}'"׳״-]/gu, ''); if (/^[\u0590-\u05FF'"׳״-]{3,}$/.test(bare)) unclear.add(bare); }
    return h && Math.abs(h.start - w.start) < 700 && Math.abs(h.end - w.end) < 700 ? { ...w, start: h.start, end: Math.max(h.end, h.start + 60) } : { ...w };
  });
  for (let k = 1; k < out.length; k++) { if (out[k].start < out[k - 1].start + 20) out[k].start = out[k - 1].start + 20; if (out[k - 1].end > out[k].start) out[k - 1].end = out[k].start; if (out[k].end < out[k].start + 40) out[k].end = out[k].start + 40; }
  return { words: match >= 0.5 ? out : words, unclear: [...unclear], match };
}
const MARK = 'הקריינות: ';
export const voiceWarnings = (old: string[], r: { unclear: string[]; match: number } | null): string[] => {
  const rest = old.filter((x) => !x.startsWith(MARK)); if (!r) return rest;
  if (r.match < 0.6) return [`${MARK}רוב הטקסט לא נשמע ברור. כדאי להקשיב לפני אישור, או לבחור קול אחר.`, ...rest];
  return r.unclear.length ? [`${MARK}כדאי להקשיב איך נשמע: ${r.unclear.slice(0, 5).join(', ')}.`, ...rest] : rest;
};
/** Says once, under the post, that the narration is made by AI. */
export function withVoiceNote(script: Script, language: 'he' | 'en', on: boolean): Script {
  const line = AI_VOICE[language]; const clean = script.post.description.replace(line, '').replace(/\n{3,}/g, '\n\n').trim();
  return { ...script, post: { ...script.post, description: on ? `${clean}\n\n${line}`.trim() : clean } };
}
