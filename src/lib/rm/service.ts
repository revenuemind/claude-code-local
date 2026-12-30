/**
 * The life of a short: writing → script review → voice / cost approval → building
 * → review → approved. Every step that costs money stops at a quote and waits.
 */
import { and, desc, eq, gte, inArray, ne } from 'drizzle-orm';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { DB } from '../db/client';
import { rmShorts, jobs } from '../db/schema';
import { enqueue, type JobType } from '../jobs/queue';
import { getAsset } from '../services/assets';
import { audit } from '../services/audit';
import { getBrand } from '../services/brands';
import { assertCan, badRequest, notFound, type Actor } from '../services/context';
import { resolveCredentials } from '../services/engines';
import { storage } from '../storage';
import { claudePath } from './claude';
import { getSettings } from './settings';
import { voiceReady } from './voice';
import { narrationOf, scriptSchema, STYLES, styleOf, templateFor, type TemplateId, VOICE_MODES, type Quote, type Script, type ShortStatus } from './types';
import { offlineScript } from './writer';
import { fromRoot } from '../root';
import { getLook, orgName } from './clients';
import { pickGift, withGift } from './gifts';
import { kitOf } from './versions';

export type ShortRow = typeof rmShorts.$inferSelect;
const MOODS = ['inspiring', 'uplifting', 'corporate', 'energetic', 'calm', 'cinematic', 'dramatic', 'none'] as const;

export const createSchema = z.object({
  kind: z.enum(['topic', 'script', 'recording']),
  text: z.string().trim().max(12_000).default(''),
  language: z.enum(['he', 'en']).default('he'),
  seconds: z.number().int().min(15).max(90).default(40),
  writer: z.enum(['claude', 'offline']).default('claude'),
  voiceMode: z.enum(VOICE_MODES).default('recording'),
  voiceAssetId: z.string().max(80).nullable().default(null),
  presenterAssetId: z.string().max(80).nullable().default(null),
  imageAssetIds: z.array(z.string().max(80)).max(8).default([]),
  music: z.enum(MOODS).default('inspiring'),
  brandId: z.string().max(80).nullable().default(null),
  /** Left out: the style of the workspace. */
  style: z.enum(STYLES).optional(),
  /** A gift's id, null for none, left out for the studio to choose. */
  giftId: z.string().max(40).nullable().optional(),
});

/** What the dashboard needs to know about one short. */
export const shortView = ({ orgId: _o, createdBy: _c, jobId: _j, voiceWords, ...s }: ShortRow) => ({ ...s, hasWords: !!voiceWords, approvedFolder: s.exportDir ? path.basename(s.exportDir) : null });

export async function getShort(db: DB, orgId: string, id: string): Promise<ShortRow> {
  const [row] = await db.select().from(rmShorts).where(and(eq(rmShorts.id, id), eq(rmShorts.orgId, orgId))).limit(1);
  if (!row) throw notFound('Short');
  return row;
}
export async function listShorts(db: DB, actor: Actor) {
  assertCan(actor, 'project.read');
  return db.select({ id: rmShorts.id, title: rmShorts.title, status: rmShorts.status, stage: rmShorts.stage, progress: rmShorts.progress, error: rmShorts.error, thumbAssetId: rmShorts.thumbAssetId, videoAssetId: rmShorts.videoAssetId, language: rmShorts.language, inputKind: rmShorts.inputKind, updatedAt: rmShorts.updatedAt, approvedAt: rmShorts.approvedAt, daily: rmShorts.daily })
    .from(rmShorts).where(eq(rmShorts.orgId, actor.orgId)).orderBy(desc(rmShorts.updatedAt)).limit(300);
}
export async function patchShort(db: DB, id: string, patch: Partial<typeof rmShorts.$inferInsert>) {
  const [row] = await db.update(rmShorts).set({ ...patch, updatedAt: new Date() }).where(eq(rmShorts.id, id)).returning();
  return row;
}
async function start(db: DB, actor: Actor, s: ShortRow, type: JobType, status: ShortStatus, payload: Record<string, unknown> = {}, patch: Partial<typeof rmShorts.$inferInsert> = {}) {
  await stopJob(db, s);
  const job = await enqueue(db, { orgId: s.orgId, type, payload: { shortId: s.id, ...payload }, createdBy: actor.userId, maxAttempts: 1, priority: (type === 'short.build' ? 2 : 4) - (s.daily ? 3 : 0) });
  return patchShort(db, s.id, { status, stage: 'queued', progress: 0, error: null, jobId: job.id, ...patch });
}
async function stopJob(db: DB, s: ShortRow) {
  if (s.jobId) await db.update(jobs).set({ status: 'canceled', finishedAt: new Date(), lockedAt: null }).where(and(eq(jobs.id, s.jobId), inArray(jobs.status, ['queued', 'running'])));
}
async function kindOf(db: DB, orgId: string, id: string, kinds: string[], what: string) {
  const a = await getAsset(db, orgId, id);
  if (!kinds.includes(a.kind) || (what === 'presenter' && !a.width)) throw badRequest(`${what}: wrong file type (${a.mimeType})`);
  return a;
}

export async function createShort(db: DB, actor: Actor, input: unknown, daily: object | null = null): Promise<ShortRow> {
  assertCan(actor, 'generate');
  const d = createSchema.parse(input);
  if (d.kind !== 'recording' && d.text.length < 3) throw badRequest('Write a topic or a script first');
  if (d.kind === 'recording' && !d.voiceAssetId) throw badRequest('Add a recording first');
  if (d.voiceAssetId) await kindOf(db, actor.orgId, d.voiceAssetId, ['audio', 'video'], 'voice');
  if (d.presenterAssetId) await kindOf(db, actor.orgId, d.presenterAssetId, ['video'], 'presenter');
  for (const id of d.imageAssetIds) await kindOf(db, actor.orgId, id, ['image'], 'image');
  if (d.brandId) await getBrand(db, actor.orgId, d.brandId);
  if (d.writer === 'offline' && d.kind !== 'script') throw badRequest('Without Claude, paste a full script');
  const settings = await getSettings(db, actor.orgId);
  const presenter = d.presenterAssetId; const gift = d.brandId ? null : await pickGift(db, actor.orgId, settings.gifts, d.giftId);
  const [row] = await db.insert(rmShorts).values({
    orgId: actor.orgId, createdBy: actor.userId, status: 'writing', title: (d.text || 'הקלטה').split('\n')[0].slice(0, 80), inputKind: d.kind, inputText: d.text, language: d.language, seconds: d.seconds, writer: d.writer,
    template: templateFor(d.style ?? settings.style, !!presenter), gift: gift as unknown as Record<string, unknown> | null, voiceMode: d.kind === 'recording' ? 'recording' : d.voiceMode, voiceAssetId: d.voiceAssetId, presenterAssetId: presenter, presenterFaceY: settings.presenterFaceY, brandId: d.brandId, music: d.music, imageAssetIds: d.imageAssetIds, daily: daily as Record<string, unknown> | null,
  }).returning();
  await audit(db, actor, 'short.create', { type: 'short', id: row.id }, { kind: d.kind });
  if (d.writer === 'offline') {
    const images = await Promise.all(d.imageAssetIds.map(async (id) => ({ id, name: (await getAsset(db, actor.orgId, id)).name })));
    const script = withGift(offlineScript(d.text, d.language, images), gift);
    if ((await getLook(db, actor.orgId)).client) script.post.hashtags = [`#${(await orgName(db, actor.orgId)).replace(/[^\p{L}\p{N}]+/gu, '')}`];
    return patchShort(db, row.id, { status: 'script_review', script, title: script.title });
  }
  return start(db, actor, row, 'short.script', 'writing');
}

const busy = (s: ShortRow) => s.status === 'writing' || s.status === 'building';
const asScript = (s: ShortRow): Script => { if (!s.script) throw badRequest('There is no script yet'); return scriptSchema.parse(s.script); };

/** Edits from the dashboard. Changing what is said after the voice was made drops that voice. */
export async function saveScript(db: DB, actor: Actor, id: string, input: unknown): Promise<ShortRow> {
  assertCan(actor, 'project.write');
  const s = await getShort(db, actor.orgId, id);
  if (busy(s)) throw badRequest('Wait until the current step ends');
  const next = scriptSchema.parse(input);
  const changed = s.script ? narrationOf(asScript(s)) !== narrationOf(next) : true;
  return patchShort(db, id, { script: next, title: next.title, status: 'script_review', ...(changed && s.inputKind !== 'recording' ? dropVoice(s) : {}) });
}
function dropVoice(s: ShortRow): Partial<typeof rmShorts.$inferInsert> {
  const quotes = (s.quotes as unknown as Quote[]).filter((q) => q.kind !== 'voice');
  return { voiceAssetId: null, voiceWords: null, quotes: quotes as unknown as Array<Record<string, unknown>> };
}

export async function reviseShort(db: DB, actor: Actor, id: string, note: unknown): Promise<ShortRow> {
  assertCan(actor, 'generate');
  const text = z.string().trim().min(2).max(2000).parse(note);
  const s = await getShort(db, actor.orgId, id);
  if (busy(s)) throw badRequest('Wait until the current step ends');
  asScript(s);
  return start(db, actor, s, 'short.script', 'writing', { note: text, rebuild: s.status === 'review' || s.status === 'approved' }, { notes: [...s.notes, { at: new Date().toISOString(), text }] });
}

/** After the script is approved (or a missing part arrives): go to the next thing that is still missing, or build. */
export async function advance(db: DB, actor: Actor, id: string): Promise<ShortRow> {
  assertCan(actor, 'render');
  const s = await getShort(db, actor.orgId, id);
  if (busy(s)) return s;
  const script = asScript(s);
  if (s.voiceMode === 'recording' && !s.voiceAssetId) return patchShort(db, id, { status: 'needs_voice', error: null });
  // The free voice needs no yes: it runs on this computer. When it is missing the short says so and can be tried again.
  if (s.voiceMode === 'auto' && !s.voiceAssetId) {
    if (!voiceReady(await getSettings(db, actor.orgId))) return patchShort(db, id, { status: 'failed', stage: null, progress: 0, error: 'no_voice: the narration voice is not installed on this computer' });
    return start(db, actor, s, 'short.voice', 'building');
  }
  if (s.voiceMode === 'elevenlabs' && !s.voiceAssetId) {
    const quotes = s.quotes as unknown as Quote[];
    const q = quotes.find((x) => x.kind === 'voice');
    if (q?.status === 'approved') return start(db, actor, s, 'short.voice', 'building');
    if (!q || q.status === 'declined' || q.status === 'used') {
      await resolveCredentials(db, actor.orgId, 'elevenlabs'); // a clear error when no key is connected
      if (!(await getSettings(db, actor.orgId)).elevenVoiceId) throw badRequest('Choose an ElevenLabs voice id in the studio settings first');
      const chars = narrationOf(script).length;
      const fresh: Quote = { kind: 'voice', provider: 'elevenlabs', amount: chars, unit: 'chars', detail: 'eleven_v3', status: 'pending', at: new Date().toISOString() };
      return patchShort(db, id, { status: 'needs_cost', error: null, quotes: [...quotes.filter((x) => x.kind !== 'voice'), fresh] as unknown as Array<Record<string, unknown>> });
    }
    return patchShort(db, id, { status: 'needs_cost', error: null });
  }
  return start(db, actor, s, 'short.build', 'building');
}

export async function attach(db: DB, actor: Actor, id: string, input: unknown): Promise<ShortRow> {
  assertCan(actor, 'project.write');
  const d = z.object({ voiceAssetId: z.string().max(80).nullable().optional(), presenterAssetId: z.string().max(80).nullable().optional(), presenterFaceY: z.number().int().min(100).max(1500).optional(), voiceMode: z.enum(VOICE_MODES).optional(), music: z.enum(MOODS).optional(), style: z.enum(STYLES).optional() }).parse(input);
  const s = await getShort(db, actor.orgId, id);
  if (busy(s)) throw badRequest('Wait until the current step ends');
  const patch: Partial<typeof rmShorts.$inferInsert> = {};
  if (d.voiceAssetId !== undefined) { if (d.voiceAssetId) await kindOf(db, actor.orgId, d.voiceAssetId, ['audio', 'video'], 'voice'); Object.assign(patch, { voiceAssetId: d.voiceAssetId, voiceWords: null, voiceMode: 'recording' }); }
  if (d.voiceMode && d.voiceMode !== s.voiceMode) Object.assign(patch, { voiceMode: d.voiceMode, ...(d.voiceAssetId ? {} : dropVoice(s)), ...(s.status === 'needs_voice' || s.status === 'needs_cost' ? { status: 'script_review' } : {}) });
  if (d.presenterAssetId !== undefined) { if (d.presenterAssetId) await kindOf(db, actor.orgId, d.presenterAssetId, ['video'], 'presenter'); Object.assign(patch, { presenterAssetId: d.presenterAssetId, template: templateFor(styleOf(s.template), !!d.presenterAssetId) }); }
  if (d.style) patch.template = templateFor(d.style, ((patch.template ?? s.template) as TemplateId).endsWith('-avatar'));
  if (d.presenterFaceY !== undefined) patch.presenterFaceY = d.presenterFaceY;
  if (d.music) patch.music = d.music;
  return patchShort(db, id, patch);
}

// ───────────────────────── Cost gate ─────────────────────────

export const CREDITS_PER_SECOND = { '1080p': 2.5, '720p': 1.5 } as const;

/** Credits approved since midnight in the workspace. */
export async function creditsToday(db: DB, orgId: string): Promise<number> {
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const rows = await db.select({ quotes: rmShorts.quotes }).from(rmShorts).where(and(eq(rmShorts.orgId, orgId), gte(rmShorts.updatedAt, day)));
  return rows.flatMap((x) => x.quotes as unknown as Quote[]).filter((q) => q.unit === 'credits' && q.status === 'approved' && new Date(q.at) >= day).reduce((n, q) => n + q.amount, 0);
}

/** Price a talking avatar for the finished voice. Nothing is generated here or after approval: the studio prepares the order. */
export async function quoteAvatar(db: DB, actor: Actor, id: string): Promise<ShortRow> {
  assertCan(actor, 'generate');
  const s = await getShort(db, actor.orgId, id);
  const t = s.timing as { durationMs?: number } | null;
  if (!s.voiceAssetId || !t?.durationMs) throw badRequest('Make the video with its voice first, then price the avatar');
  const st = await getSettings(db, actor.orgId);
  const sec = Math.ceil(t.durationMs / 1000);
  const amount = Math.ceil(sec * CREDITS_PER_SECOND[st.avatarQuality] * 10) / 10;
  const q: Quote = { kind: 'avatar', provider: 'higgsfield', amount, unit: 'credits', detail: `Wan 2.7, ${st.avatarQuality}, ${sec}s`, status: 'pending', at: new Date().toISOString() };
  return patchShort(db, id, { quotes: [...(s.quotes as unknown as Quote[]).filter((x) => x.kind !== 'avatar'), q] as unknown as Array<Record<string, unknown>> });
}

export async function decideQuote(db: DB, actor: Actor, id: string, input: unknown): Promise<ShortRow> {
  assertCan(actor, 'publish');
  const d = z.object({ kind: z.enum(['voice', 'avatar']), approve: z.boolean(), amount: z.number() }).parse(input);
  const s = await getShort(db, actor.orgId, id);
  const quotes = s.quotes as unknown as Quote[];
  const q = quotes.find((x) => x.kind === d.kind);
  if (!q || q.status !== 'pending') throw badRequest('There is no open quote');
  // The approval is for the number that was on the screen, nothing else.
  if (q.amount !== d.amount) throw badRequest('The price changed. Look at the new quote and approve again');
  if (d.approve && q.unit === 'credits') {
    const cap = (await getSettings(db, actor.orgId)).dailyCredits; const used = await creditsToday(db, actor.orgId);
    if (used + q.amount > cap) throw badRequest(`Over the daily credit limit (${used} of ${cap} used today, this costs ${q.amount}). Raise the limit in the studio settings if you want it`);
  }
  const next = quotes.map((x) => (x === q ? { ...x, status: d.approve ? 'approved' : 'declined', at: new Date().toISOString() } : x));
  await audit(db, actor, d.approve ? 'short.cost.approve' : 'short.cost.decline', { type: 'short', id }, { ...q });
  const row = await patchShort(db, id, { quotes: next as unknown as Array<Record<string, unknown>>, ...(d.kind === 'voice' && !d.approve ? { status: 'script_review' } : {}) });
  if (!d.approve) return row;
  return d.kind === 'voice' ? advance(db, actor, id) : start(db, actor, row, 'short.avatar', row.status as ShortStatus);
}

// ───────────────────────── Approval and export ─────────────────────────

export const exportRoot = () => process.env.RM_EXPORT_DIR || fromRoot('Ready to publish');
const safeName = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 60).trim() || 'short';

export function postText(script: Script): string {
  const p = script.post; const line = '─'.repeat(30);
  const own = ([['Instagram', p.instagram], ['TikTok', p.tiktok], ['Facebook', p.facebook], ['Threads / Bluesky / WhatsApp', p.brief]] as const).flatMap(([n, t]) => (t ? ['', n, line, t] : []));
  return [own.length ? 'YouTube' : 'YouTube / TikTok / Instagram / Facebook', line, p.title, '', p.description, '', p.hashtags.join(' '), ...own, '', 'X', line, ...p.xThread.map((x, i) => `${i + 1}. ${x}`), '', 'LinkedIn', line, p.linkedin, ...(script.sources.length ? ['', 'Sources', line, ...script.sources.map((s) => `${s.title}: ${s.url}`)] : [])].join('\r\n');
}

/** "Approve" copies the finished files to the ready-to-publish folder. It publishes nothing. */
export async function approveShort(db: DB, actor: Actor, id: string): Promise<ShortRow> {
  assertCan(actor, 'publish');
  const s = await getShort(db, actor.orgId, id);
  if (s.status !== 'review' || !s.videoAssetId) throw badRequest('Only a finished video can be approved');
  const script = asScript(s);
  const now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  // Every client has a folder of its own.
  const look = await getLook(db, actor.orgId); const root = look.client ? path.join(exportRoot(), safeName(await orgName(db, actor.orgId))) : exportRoot();
  const dir = path.join(root, `${day} ${safeName(script.title)} ${s.id.slice(0, 4)}`);
  await fs.promises.mkdir(dir, { recursive: true });
  const copy = async (assetId: string | null, name: string) => { if (assetId) await fs.promises.copyFile(await storage().localPath((await getAsset(db, actor.orgId, assetId)).storageKey), path.join(dir, name)); };
  await copy(s.videoAssetId, 'video.mp4');
  await copy(s.thumbAssetId, 'cover.jpg');
  // The other versions are linked where the disk allows it, so that they take no room twice.
  const kit = kitOf(s); const link = async (assetId: string | null, name: string) => { if (!assetId) return; const from = await storage().localPath((await getAsset(db, actor.orgId, assetId)).storageKey); const to = path.join(dir, name); await fs.promises.rm(to, { force: true }); await fs.promises.link(from, to).catch(() => fs.promises.copyFile(from, to)); };
  if (kit?.alt) await link(kit.alt.assetId, 'video-opening-2.mp4');
  if (kit?.slides.length) { await fs.promises.mkdir(path.join(dir, 'carousel'), { recursive: true }); for (const [i, id] of kit.slides.entries()) await link(id, `carousel/${i + 1}.jpg`); await link(kit.pdf, 'carousel/linkedin.pdf'); }
  if (s.srt) await fs.promises.writeFile(path.join(dir, 'captions.srt'), s.srt, 'utf8');
  await fs.promises.writeFile(path.join(dir, 'post.txt'), `\ufeff${postText(script)}`, 'utf8');
  await audit(db, actor, 'short.approve', { type: 'short', id });
  return patchShort(db, id, { status: 'approved', approvedAt: now, exportDir: dir });
}

/** Puts a short aside (nothing is deleted) or brings it back. */
export async function cancelShort(db: DB, actor: Actor, id: string): Promise<ShortRow> {
  assertCan(actor, 'project.write');
  const s = await getShort(db, actor.orgId, id);
  await stopJob(db, s);
  return patchShort(db, id, { status: 'canceled', stage: null, progress: 0 });
}
export async function reopenShort(db: DB, actor: Actor, id: string): Promise<ShortRow> {
  assertCan(actor, 'project.write');
  const s = await getShort(db, actor.orgId, id);
  if (!['canceled', 'approved', 'failed'].includes(s.status)) return s;
  return patchShort(db, id, { status: s.videoAssetId ? 'review' : 'script_review', error: null });
}
export async function retryShort(db: DB, actor: Actor, id: string): Promise<ShortRow> {
  assertCan(actor, 'generate');
  const s = await getShort(db, actor.orgId, id);
  if (s.status !== 'failed') throw badRequest('Nothing to retry');
  return s.script ? advance(db, actor, id) : start(db, actor, s, 'short.script', 'writing');
}
/** Without Claude (not installed, signed out, limit reached) a typed script can still go on. */
export async function writeOffline(db: DB, actor: Actor, id: string): Promise<ShortRow> {
  assertCan(actor, 'generate');
  const s = await getShort(db, actor.orgId, id);
  if (s.status !== 'failed' || s.script || s.inputKind === 'topic' || !s.inputText) throw badRequest('This needs a full script text');
  const script = offlineScript(s.inputText, s.language as 'he' | 'en');
  return patchShort(db, id, { status: 'script_review', script, title: script.title, error: null, writer: 'offline' });
}

/**
 * After a restart of the studio: work that was cut off starts again by itself,
 * except a paid reading, which goes back to a new quote. Only for the single-process setup.
 */
export async function recoverShorts(db: DB): Promise<number> {
  const rows = await db.select().from(rmShorts).where(inArray(rmShorts.status, ['writing', 'building']));
  let again = 0;
  for (const s of rows) {
    const [job] = s.jobId ? await db.select().from(jobs).where(eq(jobs.id, s.jobId)).limit(1) : [];
    if (job?.status === 'queued') continue;
    if (job?.status === 'running' && (job.type !== 'short.voice' || s.voiceMode === 'auto')) { await db.update(jobs).set({ status: 'queued', attempts: 0, lockedAt: null, lockedBy: null, runAt: new Date() }).where(eq(jobs.id, job.id)); await patchShort(db, s.id, { stage: 'queued', progress: 0 }); again++; continue; }
    if (job?.status === 'running') await db.update(jobs).set({ status: 'failed', finishedAt: new Date(), lockedAt: null }).where(eq(jobs.id, job.id));
    await patchShort(db, s.id, { status: 'failed', stage: null, progress: 0, error: 'failed: the studio was closed in the middle of this step' });
  }
  return again;
}

export const hasClaude = () => !!claudePath();
export async function activeCount(db: DB, orgId: string) {
  const rows = await db.select({ status: rmShorts.status }).from(rmShorts).where(and(eq(rmShorts.orgId, orgId), ne(rmShorts.status, 'canceled')));
  return rows.reduce<Record<string, number>>((m, r) => { m[r.status] = (m[r.status] ?? 0) + 1; return m; }, {});
}
