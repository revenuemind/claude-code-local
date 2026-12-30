/** Background jobs of the short-video studio. Failures land on the short itself, in words the owner can act on. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { JobContext } from '../jobs/handlers';
import { FFMPEG, run } from '../media/ffmpeg';
import { createAsset, createAssetFromFile, getAsset } from '../services/assets';
import { getBrand } from '../services/brands';
import { videoLook } from './clients';
import type { Look } from './look';
import { withGift, type Gift } from './gifts';
import type { Actor } from '../services/context';
import { resolveCredentials } from '../services/engines';
import { recordUsage } from '../services/usage';
import { getAdapters } from '../providers/registry';
import { storage } from '../storage';
import { durationMs, speechParts, cleanVoice } from './audio';
import { ClaudeError, type Doing } from './claude';
import { endLive, scenesSoFar, setFrame, setLive, startLive } from './live';
import { buildShort } from './pipeline';
import { advance, getShort, patchShort, type ShortRow } from './service';
import { getSettings } from './settings';
import { pythonPath, transcribe } from './transcribe';
import { narrationOf, scriptSchema, type TemplateId, type Timing, type Word } from './types';
import { cutOf, makeOpening, picturesPdf, pickOpening, renderSlides } from './kit';
import { dropFiles, setKit, startKit } from './kit-service';
import { kitOf, type Kit } from './versions';
import { checkVoice, narrate, voiceWarnings, withVoiceNote } from './voice';
import { reviseScript, writeScript } from './writer';

type Handler = (ctx: JobContext) => Promise<Record<string, unknown>>;
const actorOf = (ctx: JobContext): Actor => ({ userId: ctx.job.createdBy ?? 'system', email: '', name: 'worker', orgId: ctx.job.orgId, orgName: '', role: 'admin', isPlatformAdmin: false, uiLocale: 'he' });
const localFile = async (ctx: JobContext, assetId: string) => { const a = await getAsset(ctx.db, ctx.job.orgId, assetId); return storage().localPath(a.storageKey); };

/** Wraps a handler: loads the short, keeps the job alive while it works, and writes a failure onto the short. */
function forShort(fn: (ctx: JobContext, s: ShortRow, work: string) => Promise<Record<string, unknown>>): Handler {
  return async (ctx) => {
    const id = (ctx.job.payload as { shortId: string }).shortId;
    const s = await getShort(ctx.db, ctx.job.orgId, id);
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-studio-'));
    fs.writeFileSync(path.join(work, 'owner.pid'), String(process.pid)); // lets the next start clear this folder if the computer goes down
    startLive(id);
    let last = 0.01;
    const beat = setInterval(() => { void ctx.progress(last).catch(() => {}); }, 30_000);
    const progress = ctx.progress;
    try {
      return await fn({ ...ctx, progress: async (p, r) => { last = p; await progress(p, r); } }, s, work);
    } catch (e) {
      if (!ctx.signal.aborted) {
        const err = e as Error;
        const code = err instanceof ClaudeError ? `claude_${err.kind}` : 'failed';
        await patchShort(ctx.db, id, { status: 'failed', stage: null, progress: 0, error: `${code}: ${err.message}`.slice(0, 1500) });
      }
      throw Object.assign(e as Error, { retryable: false });
    } finally {
      clearInterval(beat); endLive(id);
      if (!process.env.RM_KEEP_WORK) fs.rmSync(work, { recursive: true, force: true });
    }
  };
}

const script = forShort(async (ctx, s, work) => {
  const note = (ctx.job.payload as { note?: string }).note;
  const rebuild = (ctx.job.payload as { rebuild?: boolean }).rebuild;
  const st = await getSettings(ctx.db, s.orgId);
  const language = s.language as 'he' | 'en';
  let text = s.inputText;
  if (s.inputKind === 'recording' && !s.script) {
    await patchShort(ctx.db, s.id, { stage: 'transcribing', progress: 0.1 });
    if (!pythonPath()) throw new Error('no_whisper: speech recognition is not installed, so a recording cannot be turned into a script');
    const wav = path.join(work, 'in.wav');
    await cleanVoice(await localFile(ctx, s.voiceAssetId!), wav, ctx.signal);
    const t = await transcribe(wav, language, ctx.signal);
    if (!t.words.length) throw new Error('no_speech: no speech was found in the recording');
    text = t.words.map((w) => w.text).join(' ');
    await patchShort(ctx.db, s.id, { inputText: text });
  }
  await patchShort(ctx.db, s.id, { stage: note ? 'fixing' : 'writing', progress: 0.3 });
  await ctx.progress(0.3);
  const images = await Promise.all(s.imageAssetIds.map(async (id) => ({ id, name: (await getAsset(ctx.db, s.orgId, id)).name })));
  const brand = s.brandId ? await getBrand(ctx.db, s.orgId, s.brandId).catch(() => null) : null;
  const brief = brand ? [`Client: ${brand.name}`, brand.voice, brand.guidelines].filter(Boolean).join('\n') : st.brief;
  const input = { kind: s.inputKind as 'topic', text, language, seconds: s.seconds, brief, codeWord: brand ? undefined : st.codeWord || undefined, gift: s.gift as unknown as Gift | null, images };
  const before = s.script ? scriptSchema.parse(s.script) : null;
  const onDoing = (x: Doing) => setLive(s.id, x.kind === 'write' ? { doing: { kind: 'write', text: '' }, scenes: scenesSoFar(x.text) } : { doing: x });
  const next = withGift(note && before ? await reviseScript(input, before, note, !!s.voiceAssetId, ctx.signal, onDoing) : await writeScript(input, ctx.signal, onDoing), input.gift);
  if (ctx.signal.aborted) throw new Error('canceled');
  const saidChanged = !!before && narrationOf(before) !== narrationOf(next);
  const lostVoice = saidChanged && !!s.voiceAssetId && s.inputKind !== 'recording';
  const keepsGoing = !lostVoice || s.voiceMode === 'auto'; // the free voice just reads the new words
  await patchShort(ctx.db, s.id, { script: next, title: next.title, status: 'script_review', stage: null, progress: 0, error: null, ...(lostVoice ? { voiceAssetId: null, voiceWords: null, quotes: s.quotes.filter((q) => (q as { kind?: string }).kind !== 'voice') } : {}) });
  // A fix to a finished video goes straight on to a new version, unless the words changed and need a new voice.
  // A daily video goes on by itself until it is finished, or until it needs a recording.
  if ((rebuild && keepsGoing) || (s.daily && !before)) await advance(ctx.db, actorOf(ctx), s.id);
  return { scenes: next.scenes.length };
});

/** The logo and the colors of the workspace, or the logo of a brand that was chosen for this one video. */
async function lookOf(ctx: Parameters<Handler>[0], s: ShortRow): Promise<Look | null> {
  const file = (id: string) => localFile(ctx, id).catch(() => null); const look = await videoLook(ctx.db, s.orgId, file);
  const brand = s.brandId ? await getBrand(ctx.db, s.orgId, s.brandId).catch(() => null) : null; const logo = brand?.logoAssetId ? await file(brand.logoAssetId) : null;
  return logo ? { ...look, logo } : look;
}
let rendering: Promise<unknown> = Promise.resolve();
const build = forShort(async (ctx, s, work) => {
  const previous = rendering; let release = () => {};
  rendering = new Promise<void>((r) => { release = r; });
  try {
    await previous; // one render at a time; the queue shows the next one as waiting
    if (ctx.signal.aborted) throw new Error('canceled');
    const own = s.voiceMode === 'auto'; const plain = withVoiceNote(scriptSchema.parse(s.script), s.language as 'he', own);
    const sc = own ? plain : { ...plain, warnings: voiceWarnings(plain.warnings, null) };
    const ids = new Set(sc.scenes.flatMap((x) => (x.visual.type === 'media' ? [x.visual.assetId] : [])));
    const images: Record<string, string> = {};
    for (const id of ids) { const f = await localFile(ctx, id).catch(() => null); if (f) images[id] = f; }
    let saved = 0;
    const livePicture = path.join(work, 'live.jpg');
    setLive(s.id, { file: livePicture, scenes: sc.scenes.map((x) => ({ heading: x.heading, text: x.narration })) });
    const r = await buildShort({
      script: sc, language: s.language as 'he', template: s.template as TemplateId, work, signal: ctx.signal,
      voice: s.voiceMode !== 'none' && s.voiceAssetId ? { file: await localFile(ctx, s.voiceAssetId), words: (s.voiceWords as Word[] | null) ?? undefined, ai: own || s.voiceMode === 'elevenlabs' } : null,
      presenter: s.presenterAssetId ? { file: await localFile(ctx, s.presenterAssetId), faceY: s.presenterFaceY } : null,
      music: s.music === 'none' ? null : { mood: s.music as 'inspiring', seed: parseInt(s.id.slice(0, 6), 16) || 1 },
      look: await lookOf(ctx, s), images,
      quality: (process.env.RM_QUALITY as 'looks') || 'looks', livePicture,
      onTiming: (t) => setLive(s.id, { ends: t.scenes.map((x) => x.end) }), onFrame: (n, of) => setFrame(s.id, n, of),
      onStage: async (stage, p) => { if (stage !== 'render' || Date.now() - saved > 1500) { saved = Date.now(); await patchShort(ctx.db, s.id, { stage, progress: p }); await ctx.progress(p); } },
    });
    if (ctx.signal.aborted) throw new Error('canceled');
    const base = { orgId: s.orgId, createdBy: ctx.job.createdBy, source: 'render' as const, meta: { shortId: s.id } };
    const video = await createAssetFromFile(ctx.db, { ...base, name: `short-${s.id.slice(0, 8)}.mp4`, filePath: r.video, mimeType: 'video/mp4', kind: 'render' });
    const thumb = await createAssetFromFile(ctx.db, { ...base, name: `short-${s.id.slice(0, 8)}.jpg`, filePath: r.thumb, mimeType: 'image/jpeg', kind: 'thumbnail' });
    const failed = r.qa.filter((c) => !c.ok && c.level === 'error');
    await patchShort(ctx.db, s.id, {
      status: failed.length ? 'failed' : 'review', stage: null, progress: 1, error: failed.length ? `qa: ${failed.map((c) => `${c.id} ${c.detail ?? ''}`.trim()).join(', ')}` : null,
      script: sc, videoAssetId: video.id, thumbAssetId: thumb.id, srt: r.srt, qa: r.qa as unknown as Array<Record<string, unknown>>, timing: r.timing as unknown as Record<string, unknown>,
      versions: [...s.versions, { videoAssetId: video.id, at: new Date().toISOString(), note: s.notes.at(-1)?.text }].slice(-12),
    });
    if (!failed.length) await startKit(ctx.db, actorOf(ctx), s.id).catch((e: Error) => console.warn('[rm] the other versions were not started:', e.message));
    await recordUsage(ctx.db, { orgId: s.orgId, userId: ctx.job.createdBy, kind: 'render.seconds', quantity: r.timing.durationMs / 1000, jobId: ctx.job.id });
    return { videoAssetId: video.id };
  } finally { release(); }
});

/**
 * After a video is finished: the carousel pictures, their PDF and the second opening. The video itself is
 * already waiting for the owner, so a failure here is only said in its place and nothing else changes.
 */
const kit: Handler = async (ctx) => {
  const p = ctx.job.payload as { shortId: string; scene?: number }; const s = await getShort(ctx.db, ctx.job.orgId, p.shortId); const now = kitOf(s);
  if (!now || now.jobId !== ctx.job.id || !s.videoAssetId || !s.timing) return { skipped: true };
  const put = async (patch: Partial<Kit>) => { const k = kitOf(await getShort(ctx.db, s.orgId, s.id)); if (k?.jobId === ctx.job.id) await setKit(ctx.db, s.id, { ...k, ...patch }); };
  const previous = rendering; let release = () => {}; rendering = new Promise<void>((r) => { release = r; });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-studio-')); fs.writeFileSync(path.join(work, 'owner.pid'), String(process.pid));
  const beat = setInterval(() => { void ctx.progress(0.5).catch(() => {}); }, 30_000);
  try {
    await previous; if (ctx.signal.aborted) throw new Error('canceled');
    const sc = scriptSchema.parse(s.script); const timing = s.timing as unknown as Timing; const base = { orgId: s.orgId, createdBy: ctx.job.createdBy, source: 'render' as const, meta: { shortId: s.id } }; const short = s.id.slice(0, 8);
    const made: Partial<Kit> = {}; const trouble: string[] = [];
    if (p.scene === undefined || !now.slides.length) try {
      const images: Record<string, string> = {};
      for (const x of sc.scenes) if (x.visual.type === 'media') { const f = await localFile(ctx, x.visual.assetId).catch(() => null); if (f) images[x.visual.assetId] = f; }
      const files = await renderSlides({ dir: path.join(work, 'project'), work, script: sc, language: s.language as 'he', look: await lookOf(ctx, s), images, signal: ctx.signal });
      made.slides = [];
      for (const [i, f] of files.entries()) made.slides.push((await createAssetFromFile(ctx.db, { ...base, name: `carousel-${short}-${i + 1}.jpg`, filePath: f, mimeType: 'image/jpeg', kind: 'thumbnail' })).id);
      const pdf = path.join(work, 'carousel.pdf'); fs.writeFileSync(pdf, picturesPdf(files.map((f) => fs.readFileSync(f))));
      made.pdf = (await createAssetFromFile(ctx.db, { ...base, name: `carousel-${short}.pdf`, filePath: pdf, mimeType: 'application/pdf', kind: 'document' })).id;
      await put(made);
    } catch (e) { if (ctx.signal.aborted) throw e; trouble.push((e as Error).message); }
    const cut = p.scene !== undefined ? cutOf(timing, p.scene) : pickOpening(sc, timing);
    if (cut) try {
      const out = path.join(work, 'opening.mp4'); await makeOpening(await localFile(ctx, s.videoAssetId), cut, out, ctx.signal, await lookOf(ctx, s), s.template as TemplateId);
      made.alt = { ...cut, assetId: (await createAssetFromFile(ctx.db, { ...base, name: `short-${short}-opening-2.mp4`, filePath: out, mimeType: 'video/mp4', kind: 'render' })).id };
    } catch (e) { if (ctx.signal.aborted) throw e; trouble.push((e as Error).message); }
    const before = now.alt; await put({ ...made, state: trouble.length ? 'failed' : 'ready', error: trouble.length ? trouble.join(' | ').slice(0, 600) : undefined });
    if (made.alt && before) await dropFiles(ctx.db, actorOf(ctx), { ...now, slides: [], pdf: null });
    return { slides: made.slides?.length ?? 0, opening: !!made.alt };
  } catch (e) { await put({ state: 'failed', error: (e as Error).message.slice(0, 600) }); throw Object.assign(e as Error, { retryable: false }); }
  finally { release(); clearInterval(beat); fs.rmSync(work, { recursive: true, force: true }); }
};

/** The free voice of this computer: reads the script, and the speech recognition listens that every word is clear. */
async function freeVoice(ctx: JobContext, s: ShortRow, work: string) {
  const sc = scriptSchema.parse(s.script); const language = s.language as 'he' | 'en'; setLive(s.id, { scenes: sc.scenes.map((x) => ({ heading: x.heading, text: x.narration })) });
  await patchShort(ctx.db, s.id, { stage: 'speaking', progress: 0.02 });
  const said = await narrate(sc, { settings: await getSettings(ctx.db, s.orgId), language, work, signal: ctx.signal });
  if (ctx.signal.aborted) throw new Error('canceled');
  await patchShort(ctx.db, s.id, { stage: 'listening', progress: 0.08 }); await ctx.progress(0.08);
  const heard = pythonPath() ? await transcribe(said.file, language, ctx.signal).catch((e: Error) => { if (ctx.signal.aborted) throw e; console.warn('[rm] the voice was not checked:', e.message.slice(0, 300)); return null; }) : null;
  const r = heard ? checkVoice(sc, said.words, heard.words) : null;
  const a = await createAssetFromFile(ctx.db, { orgId: s.orgId, createdBy: ctx.job.createdBy, source: 'generated', name: `voice-${s.id.slice(0, 8)}.wav`, filePath: said.file, mimeType: 'audio/wav', kind: 'audio', meta: { shortId: s.id } });
  await patchShort(ctx.db, s.id, { voiceAssetId: a.id, voiceWords: r?.words ?? said.words, script: { ...sc, warnings: voiceWarnings(sc.warnings, r) }, status: 'script_review' });
  await advance(ctx.db, actorOf(ctx), s.id);
  return { voiceAssetId: a.id, match: r?.match ?? null };
}

/** ElevenLabs narration. Runs only after its quote was approved. */
const voice = forShort(async (ctx, s, work) => {
  if (s.voiceMode === 'auto') return freeVoice(ctx, s, work);
  const q = (s.quotes as Array<{ kind: string; status: string }>).find((x) => x.kind === 'voice');
  if (q?.status !== 'approved') throw new Error('cost: this voice was not approved');
  const st = await getSettings(ctx.db, s.orgId);
  // One approval pays for one reading. A second try, after a failure too, asks again.
  await patchShort(ctx.db, s.id, { stage: 'speaking', progress: 0.05, quotes: s.quotes.map((x) => ((x as { kind?: string }).kind === 'voice' ? { ...x, status: 'used' } : x)) });
  const c = await resolveCredentials(ctx.db, s.orgId, 'elevenlabs');
  const text = narrationOf(scriptSchema.parse(s.script));
  const r = await getAdapters('elevenlabs').tts!.synthesize({ text, model: 'eleven_v3', voiceId: st.elevenVoiceId, language: s.language }, { credentials: c.credentials, config: c.config, signal: ctx.signal });
  const a = await createAsset(ctx.db, { orgId: s.orgId, createdBy: ctx.job.createdBy, name: `voice-${s.id.slice(0, 8)}.mp3`, data: r.audio, mimeType: r.mimeType, kind: 'audio', source: 'generated', providerId: 'elevenlabs', modelId: 'eleven_v3' });
  await recordUsage(ctx.db, { orgId: s.orgId, userId: ctx.job.createdBy, kind: 'ai.tts.chars', quantity: text.length, providerId: 'elevenlabs', jobId: ctx.job.id });
  await patchShort(ctx.db, s.id, { voiceAssetId: a.id, voiceWords: r.words ?? null, status: 'script_review' });
  await advance(ctx.db, actorOf(ctx), s.id);
  return { voiceAssetId: a.id };
});

export const AVATAR_PROMPT = 'The man in the reference image speaks directly to the camera with a calm, confident, natural delivery. Keep his face, beard, cap logo and outfit exactly as in the reference, no changes to identity. Relaxed natural eyes with normal eyelid opening, soft natural blinks, no widening of the eyes, no sharp eyebrow raises. Subtle natural head movements, slight friendly smile between sentences. Shoulders mostly still. Static camera, soft studio lighting. Accurate lip sync to the provided audio.';

/**
 * After the avatar quote is approved: cut the voice at pauses into pieces of up
 * to 15 seconds and keep them with the motion prompt. The clips themselves are
 * made in Higgsfield, and the joined clip comes back through "add avatar clip".
 */
const avatar = forShort(async (ctx, s, work) => {
  const q = (s.quotes as Array<{ kind: string; status: string }>).find((x) => x.kind === 'avatar');
  if (q?.status !== 'approved' || !s.voiceAssetId) throw new Error('cost: this avatar was not approved');
  const wav = path.join(work, 'voice.wav');
  await cleanVoice(await localFile(ctx, s.voiceAssetId), wav, ctx.signal, !!s.voiceWords);
  const total = await durationMs(wav);
  const pauses = (await speechParts(wav, total, 0.18)).slice(1).map((p, i, a) => (i === 0 ? p.start : (a[i - 1].end + p.start) / 2));
  const cuts = [0];
  while (total - cuts[cuts.length - 1] > 14_800) {
    const from = cuts[cuts.length - 1];
    const fit = pauses.filter((p) => p > from + 5_000 && p <= from + 14_800);
    cuts.push(Math.round(fit.at(-1) ?? from + 14_500));
  }
  cuts.push(total);
  const pieces: Array<{ assetId: string; seconds: number }> = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const f = path.join(work, `part-${i + 1}.mp3`);
    await run(FFMPEG, ['-y', '-v', 'error', '-ss', String(cuts[i] / 1000), '-to', String(cuts[i + 1] / 1000), '-i', wav, '-b:a', '192k', f], { timeoutMs: 60_000 });
    const a = await createAssetFromFile(ctx.db, { orgId: s.orgId, createdBy: ctx.job.createdBy, source: 'procedural', name: `avatar-part-${i + 1}.mp3`, filePath: f, mimeType: 'audio/mpeg', kind: 'audio', meta: { shortId: s.id } });
    pieces.push({ assetId: a.id, seconds: Math.round((cuts[i + 1] - cuts[i]) / 100) / 10 });
  }
  const st = await getSettings(ctx.db, s.orgId);
  await patchShort(ctx.db, s.id, { stage: null, progress: 0, avatarOrder: { pieces, prompt: AVATAR_PROMPT, quality: st.avatarQuality, image: st.avatarImageRef, at: new Date().toISOString() } });
  return { pieces: pieces.length };
});

export const SHORT_HANDLERS = { 'short.script': script, 'short.build': build, 'short.voice': voice, 'short.avatar': avatar, 'short.kit': kit };
