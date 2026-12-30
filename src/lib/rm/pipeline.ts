/** Script (and optional voice / presenter) → finished MP4. Used by the job worker and by the command line. */
import type { Look } from './look';
import fs from 'node:fs';
import path from 'node:path';
import { FFMPEG, run } from '../media/ffmpeg';
import type { SynthOptions } from '../audio/synth';
import { timingEstimate, timingFromPauses, timingFromTranscript } from './align';
import { cleanVoice, durationMs, levels, master, musicBed, speechParts } from './audio';
import type { Caption } from './captions';
import { qualityChecks } from './qa';
import { checkProject, renderProject } from './render';
import { composeProject } from './template';
import { pythonPath, transcribe } from './transcribe';
import { styleOf, type QaCheck, type Script, type TemplateId, type Timing, type Word } from './types';

export type Stage = 'voice' | 'timing' | 'compose' | 'check' | 'render' | 'master' | 'qa';

export interface BuildInput {
  script: Script;
  language: 'he' | 'en';
  template: TemplateId;
  work: string;
  voice?: { file: string; words?: Word[]; clean?: boolean; ai?: boolean } | null;
  presenter?: { file: string; faceY?: number; strip?: string } | null;
  music?: { mood: SynthOptions['mood']; seed: number; volume?: number } | { file: string; volume?: number } | null;
  effects?: boolean;
  look?: Look | null;
  images?: Record<string, string>;
  quality?: 'draft' | 'looks' | 'delivery';
  skipLayoutCheck?: boolean;
  signal?: AbortSignal;
  onStage?: (s: Stage, p: number) => void | Promise<void>;
  /** For the small screen that shows the video while it is being built. */
  onTiming?: (t: Timing) => void;
  onFrame?: (done: number, total: number) => void;
  livePicture?: string;
}
export interface BuildResult { video: string; thumb: string; srt: string; timing: Timing; captions: Caption[]; qa: QaCheck[] }

const stamp = (ms: number) => { const p = (n: number, l = 2) => String(Math.floor(n)).padStart(l, '0'); return `${p(ms / 3_600_000)}:${p((ms / 60_000) % 60)}:${p((ms / 1000) % 60)},${p(ms % 1000, 3)}`; };

export async function buildShort(o: BuildInput): Promise<BuildResult> {
  fs.mkdirSync(o.work, { recursive: true });
  const stage = async (s: Stage, p: number) => { if (o.signal?.aborted) throw new Error('canceled'); await o.onStage?.(s, p); };
  let timing: Timing; let voice: string | null = null; let level: number[] | undefined;

  if (o.voice) {
    await stage('voice', 0.02);
    voice = path.join(o.work, 'voice.wav');
    // Provider audio is already clean and its word times refer to the untouched file.
    await cleanVoice(o.voice.file, voice, o.signal, o.voice.clean === false || !!o.voice.words);
    const spoken = await durationMs(voice);
    await stage('timing', 0.06);
    const total = spoken + 650;
    if (o.voice.words?.length) timing = timingFromTranscript(o.script, o.voice.words, total, 'provider');
    else if (pythonPath()) {
      const t = await transcribe(voice, o.language, o.signal).catch((e: Error) => { if (o.signal?.aborted) throw e; console.warn('[rm] transcription failed, using pauses:', e.message.slice(0, 300)); return null; });
      timing = t?.words.length ? timingFromTranscript(o.script, t.words, total) : timingFromPauses(o.script, await speechParts(voice, spoken), total);
    } else timing = timingFromPauses(o.script, await speechParts(voice, spoken), total);
    level = await levels(voice);
  } else timing = timingEstimate(o.script);

  o.onTiming?.(timing);
  await stage('compose', 0.12);
  let music: string | null = null; let musicVolume = 0.13;
  if (o.music) {
    if ('file' in o.music) music = o.music.file;
    else { music = path.join(o.work, 'music.wav'); musicBed(music, timing.durationMs, o.music.mood, o.music.seed); }
    musicVolume = o.music.volume ?? (voice ? 0.13 : 0.5);
  }
  const project = path.join(o.work, 'project');
  let presenter: { file: string; durationMs: number; faceY: number; strip: string } | null = null;
  if (o.presenter) {
    presenter = { file: o.presenter.file, durationMs: await durationMs(o.presenter.file), faceY: o.presenter.faceY ?? 420, strip: o.presenter.strip ?? '#d9d9e1' };
    // A clip that ends a moment before the video holds its last frame instead of disappearing.
    const short = timing.durationMs - presenter.durationMs;
    if (short > 0 && short <= 2_000) {
      const held = path.join(o.work, 'presenter.mp4');
      await run(FFMPEG, ['-y', '-v', 'error', '-i', presenter.file, '-an', '-vf', `fps=30,tpad=stop_mode=clone:stop_duration=${((short + 200) / 1000).toFixed(2)}`, '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p', held], { timeoutMs: 600_000, signal: o.signal });
      presenter = { ...presenter, file: held, durationMs: await durationMs(held) };
    }
  }
  const { captions } = composeProject({ dir: project, script: o.script, timing, template: o.template, language: o.language, voice, aiVoice: !!o.voice?.ai, music, musicVolume, effects: o.effects, level, presenter, look: o.look, images: o.images });

  let layout: Awaited<ReturnType<typeof checkProject>> | null = null;
  if (!o.skipLayoutCheck) { await stage('check', 0.16); layout = await checkProject(project, o.signal); }

  await stage('render', 0.25);
  const raw = path.join(o.work, 'raw.mp4');
  await renderProject(project, raw, { quality: o.quality, signal: o.signal, livePicture: o.livePicture, onFrame: o.onFrame, onProgress: (p) => { void o.onStage?.('render', 0.25 + p * 0.6); } });

  await stage('master', 0.87);
  const video = path.join(o.work, 'final.mp4');
  await master(raw, video, voice ? -14.5 : -16, o.signal, styleOf(o.template) === 'depth');
  fs.rmSync(raw, { force: true });
  const thumb = path.join(o.work, 'thumb.jpg');
  const t0 = timing.scenes[0];
  await run(FFMPEG, ['-y', '-v', 'error', '-ss', String(Math.max(0.6, (t0.end - 350) / 1000)), '-i', video, '-frames:v', '1', '-q:v', '3', thumb], { timeoutMs: 60_000 });
  const srt = captions.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.words.map((w) => w.text).join(' ')}\n`).join('\n');

  await stage('qa', 0.93);
  const qa = await qualityChecks({ video, script: o.script, timing, captions, layout, hasVoice: !!voice });
  return { video, thumb, srt, timing, captions, qa };
}
