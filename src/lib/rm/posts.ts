/**
 * The posting calendar: one post is a finished video, its text and a time, and it goes to several networks.
 * Pressing "schedule" is the owner's approval for exactly what the screen shows. Nothing is sent while the
 * main switch is off, a paid network needs its price approved, and a post is never sent twice by itself.
 */
import fs from 'node:fs';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db/client';
import { assets, jobs, posts, publications, rmShorts, socialAccounts } from '../db/schema';
import type { JobContext } from '../jobs/handlers';
import { enqueue } from '../jobs/queue';
import { FFMPEG, probe, run } from '../media/ffmpeg';
import { blueskySession, dailymotionToken, PUBLISHERS } from '../publishing/adapters';
import { costUsd, isNetwork, lettersIn, network, NETWORKS, problemsFor, type NetworkId } from '../publishing/networks';
import { OAUTH_PLATFORMS, redirectUri, refreshTokens, type OAuthPlatform } from '../publishing/oauth';
import { ProviderError } from '../providers/types';
import { httpJson } from '../providers/http';
import { encryptSecret } from '../security/crypto';
import { createAssetFromFile, deleteAsset, getAsset, tmpFile } from '../services/assets';
import { audit } from '../services/audit';
import { assertCan, badRequest, notFound, type Actor } from '../services/context';
import { accountTokens, listAccounts } from '../services/publishing';
import { recordUsage } from '../services/usage';
import { storage } from '../storage';
import { spread } from './calendar';
import { getPublishSettings, oauthApp } from './publish-settings';
import { approveShort, getShort } from './service';
import { scriptSchema, type Script } from './types';
import { textsFor, threadFor } from './texts';
import { videoFor, kitOf } from './versions';

export type PostRow = typeof posts.$inferSelect;
export type TargetRow = typeof publications.$inferSelect;
/** missed = its time passed while it could not go out. unsure = the network may already have it. ready = the owner posts it by hand. */
export type TargetStatus = 'draft' | 'scheduled' | 'publishing' | 'processing' | 'published' | 'practiced' | 'ready' | 'missed' | 'failed' | 'unsure' | 'canceled';
export type PostState = 'draft' | 'scheduled' | 'publishing' | 'waiting' | 'done' | 'canceled';
const OPEN: TargetStatus[] = ['draft', 'scheduled', 'ready', 'missed', 'failed', 'unsure'];

export function stateOf(p: Pick<PostRow, 'status'>, targets: Array<Pick<TargetRow, 'status'>>): PostState {
  if (p.status !== 'scheduled') return p.status as PostState;
  const has = (...s: string[]) => targets.some((t) => s.includes(t.status));
  return has('ready', 'missed', 'failed', 'unsure') ? 'waiting' : has('publishing') ? 'publishing' : has('scheduled') ? 'scheduled' : 'done';
}

export async function publishFacts(db: DB, orgId: string, videoAssetId: string) {
  const a = await getAsset(db, orgId, videoAssetId);
  return { seconds: a.durationMs ? a.durationMs / 1000 : null, width: a.width, height: a.height, mb: (a.sizeBytes ?? 0) / 1048576 };
}

// ───────────────────────── Videos that come in ─────────────────────────

/** Makes an uploaded video ready for every network: MP4 with H.264 and AAC, and a cover picture. */
export async function prepareVideo(db: DB, actor: Actor, assetId: string) {
  assertCan(actor, 'asset.write');
  let a = await getAsset(db, actor.orgId, assetId);
  if (a.kind !== 'video' && a.kind !== 'render') throw badRequest('This is not a video');
  const src = await storage().localPath(a.storageKey); const info = await probe(src).catch(() => null);
  if (!info?.hasVideo || !info.durationMs) throw badRequest('Not a valid media file');
  if (a.mimeType !== 'video/mp4' || info.codec !== 'h264') {
    const out = tmpFile('mp4');
    try {
      const video = info.codec === 'h264' ? ['-c:v', 'copy'] : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p'];
      await run(FFMPEG, ['-y', '-v', 'error', '-i', src, '-map', '0:v:0', '-map', '0:a:0?', ...video, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], { timeoutMs: 20 * 60_000 });
      const made = await createAssetFromFile(db, { orgId: actor.orgId, createdBy: actor.userId, name: a.name.replace(/\.\w+$/, '') + '.mp4', filePath: out, mimeType: 'video/mp4', kind: 'video', source: 'upload' });
      await deleteAsset(db, actor, a.id); // the studio's own copy of the upload, replaced by the converted one
      a = made;
    } finally { fs.rmSync(out, { force: true }); }
  }
  const thumb = await coverOf(db, actor, a.id);
  return { videoAssetId: a.id, thumbAssetId: thumb, name: a.name, facts: { ...(await publishFacts(db, actor.orgId, a.id)), ...((({ width, height }) => ({ width, height }))(info)) } };
}
async function coverOf(db: DB, actor: Actor, videoAssetId: string): Promise<string | null> {
  const a = await getAsset(db, actor.orgId, videoAssetId); const out = tmpFile('jpg');
  try {
    await run(FFMPEG, ['-y', '-v', 'error', '-ss', String(Math.min(1, (a.durationMs ?? 0) / 3000)), '-i', await storage().localPath(a.storageKey), '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', out], { timeoutMs: 60_000 });
    return (await createAssetFromFile(db, { orgId: actor.orgId, createdBy: actor.userId, name: 'cover.jpg', filePath: out, mimeType: 'image/jpeg', kind: 'thumbnail', source: 'procedural' })).id;
  } catch { return null; } finally { fs.rmSync(out, { force: true }); }
}

// ───────────────────────── Create and change ─────────────────────────

const targetSchema = z.object({ network: z.string().refine(isNetwork, 'unknown network'), accountId: z.string().max(100).nullable().default(null), title: z.string().trim().max(300).optional(), caption: z.string().trim().max(6000).optional(), thread: z.array(z.string().trim().min(1).max(1000)).max(8).default([]) });
const postSchema = z.object({
  videoAssetId: z.string().max(100).optional(), shortId: z.string().max(100).nullable().default(null), thumbAssetId: z.string().max(100).nullable().default(null), brandId: z.string().max(100).nullable().default(null),
  title: z.string().trim().max(300).default(''), caption: z.string().trim().max(6000).default(''), hashtags: z.array(z.string().trim().max(80)).max(30).default([]).transform((a) => a.filter(Boolean).map((t) => (t.startsWith('#') ? t : `#${t.replace(/\s+/g, '_')}`))),
  language: z.enum(['he', 'en', 'ar', 'ru', 'am']).catch('he').default('he'), aiMade: z.boolean().default(false),
  /** 2 = the version that starts from the strongest moment. Only a studio video has one. */
  opening: z.union([z.literal(1), z.literal(2)]).default(1),
  scheduledAt: z.string().datetime().nullable().default(null), targets: z.array(targetSchema).min(1).max(30),
});
const createSchema = z.object({ posts: z.array(postSchema).min(1).max(50), schedule: z.boolean().default(false), /** The price that was on the screen when the owner pressed. */ approvedUsd: z.number().min(0).default(0) });

type Target = z.infer<typeof targetSchema>;
async function checkTargets(db: DB, orgId: string, list: Target[], base: { title: string; caption: string }, videoAssetId: string, script: Script | null, strict: boolean) {
  const accounts = new Map((await db.select({ id: socialAccounts.id, platform: socialAccounts.platform, status: socialAccounts.status }).from(socialAccounts).where(eq(socialAccounts.orgId, orgId))).map((a) => [a.id, a]));
  const facts = await publishFacts(db, orgId, videoAssetId); const seen = new Set<string>();
  const auto = textsFor(list.map((t) => t.network), base, script);
  return list.map((t) => {
    const key = `${t.network}:${t.accountId ?? ''}`; if (seen.has(key)) throw badRequest('The same network was chosen twice'); seen.add(key);
    const acc = t.accountId ? accounts.get(t.accountId) : null;
    if (t.accountId && (!acc || acc.platform !== t.network)) throw badRequest('This account does not belong to the network');
    const title = t.title ?? auto[t.network].title; const caption = t.caption ?? auto[t.network].caption;
    const thread = t.network === 'x' ? t.thread : [];
    const stop = problemsFor(t.network, facts, caption, title).find((p) => p.stop) ?? (thread.some((x) => lettersIn('x', x) > network('x').text) ? { what: 'text_long' as const } : undefined);
    if (strict && stop) throw badRequest(`problem:${stop.what}:${t.network}`);
    return { ...t, title, caption, thread, costUsd: acc && acc.status !== 'practice' ? costUsd(t.network, caption, thread) : 0 };
  });
}
const cents = (n: number) => Math.round(n * 1000) / 1000;
function checkCost(total: number, approved: number) { if (cents(total) > cents(approved) + 0.0005) throw badRequest(`cost:${cents(total)}`); }
function checkTime(at: Date | null) { if (!at) throw badRequest('Choose a time first'); if (at.getTime() < Date.now() - 60_000) throw badRequest('This time has already passed'); }

export async function createPosts(db: DB, actor: Actor, input: unknown) {
  assertCan(actor, 'publish');
  const d = createSchema.parse(input); const plan = []; let total = 0;
  for (const p of d.posts) {
    const at = p.scheduledAt ? new Date(p.scheduledAt) : null; if (d.schedule) checkTime(at);
    let videoAssetId = p.videoAssetId; let thumb = p.thumbAssetId; let script: Script | null = null; let brandId = p.brandId;
    if (p.shortId) {
      const s = await getShort(db, actor.orgId, p.shortId);
      if (!s.videoAssetId || !['review', 'approved'].includes(s.status)) throw badRequest('Only a finished video can be scheduled');
      videoAssetId = videoFor(s, p.opening); thumb = s.thumbAssetId; brandId = s.brandId; script = scriptSchema.parse(s.script);
    }
    if (!videoAssetId) throw badRequest('Choose a video');
    const v = await getAsset(db, actor.orgId, videoAssetId); if (!v.mimeType.startsWith('video/')) throw badRequest('This is not a video');
    const targets = await checkTargets(db, actor.orgId, p.targets, p, videoAssetId, script, d.schedule);
    total += targets.reduce((n, t) => n + t.costUsd, 0);
    plan.push({ p, at, videoAssetId, thumb, brandId, targets });
  }
  if (d.schedule) checkCost(total, d.approvedUsd);
  const ids: string[] = [];
  for (const { p, at, videoAssetId, thumb, brandId, targets } of plan) {
    // Scheduling a studio video is also the approval of the video itself.
    if (p.shortId && d.schedule && (await getShort(db, actor.orgId, p.shortId)).status === 'review') await approveShort(db, actor, p.shortId);
    const [row] = await db.insert(posts).values({ orgId: actor.orgId, createdBy: actor.userId, brandId, shortId: p.shortId, videoAssetId, thumbAssetId: thumb, title: p.title, caption: p.caption, hashtags: p.hashtags, language: p.language, aiMade: p.aiMade, opening: p.shortId ? p.opening : 1, scheduledAt: at, status: 'draft' }).returning();
    await putTargets(db, actor, row.id, videoAssetId, thumb, targets, p.hashtags);
    if (d.schedule) await arm(db, actor, row.id, at!);
    ids.push(row.id);
  }
  await audit(db, actor, d.schedule ? 'post.schedule' : 'post.draft', { type: 'post', id: ids[0] }, { posts: ids.length, usd: cents(total) });
  return listPosts(db, actor, { ids });
}
const putTargets = (db: DB, actor: Actor, postId: string, _video: string, thumb: string | null, list: Array<Target & { title: string; caption: string; thread: string[]; costUsd: number }>, hashtags: string[]) =>
  db.insert(publications).values(list.map((t) => ({ orgId: actor.orgId, postId, platform: t.network, socialAccountId: t.accountId, title: t.title, caption: t.caption, thread: t.thread, hashtags, privacy: 'public', thumbnailAssetId: thumb, costUsd: t.costUsd, status: 'draft', createdBy: actor.userId })));

async function targetsOf(db: DB, postId: string) { return db.select().from(publications).where(eq(publications.postId, postId)).orderBy(asc(publications.createdAt), asc(publications.id)); }
export async function getPost(db: DB, orgId: string, id: string): Promise<PostRow> {
  const [p] = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.orgId, orgId))).limit(1); if (!p) throw notFound('Post'); return p;
}
async function disarm(db: DB, t: TargetRow) { if (t.jobId) await db.update(jobs).set({ status: 'canceled', finishedAt: new Date() }).where(and(eq(jobs.id, t.jobId), eq(jobs.status, 'queued'))); }

/** Puts the open networks of a post in the queue for a time. */
async function arm(db: DB, actor: Actor, id: string, at: Date, only?: string) {
  for (const t of await targetsOf(db, id)) {
    if ((only && t.id !== only) || !OPEN.includes(t.status as TargetStatus)) continue;
    await disarm(db, t);
    const job = await enqueue(db, { orgId: actor.orgId, type: 'post.send', payload: { targetId: t.id }, createdBy: actor.userId, runAt: at, maxAttempts: 4, priority: 5 });
    await db.update(publications).set({ status: 'scheduled', scheduledAt: at, jobId: job.id, error: null, updatedAt: new Date() }).where(eq(publications.id, t.id));
  }
  await db.update(posts).set({ status: 'scheduled', ...(only ? {} : { scheduledAt: at }), updatedAt: new Date() }).where(eq(posts.id, id));
}

/** Changes text, time or networks of a post that has not started going out. */
export async function updatePost(db: DB, actor: Actor, id: string, input: unknown) {
  assertCan(actor, 'publish');
  const p = await getPost(db, actor.orgId, id); const now = await targetsOf(db, id);
  if (now.some((t) => !OPEN.includes(t.status as TargetStatus) && t.status !== 'canceled')) throw badRequest('This video already went out to some networks');
  const d = z.object({ title: z.string().trim().max(300), caption: z.string().trim().max(6000), hashtags: postSchema.shape.hashtags, aiMade: z.boolean(), scheduledAt: z.string().datetime().nullable(), targets: z.array(targetSchema).min(1).max(30), schedule: z.boolean(), approvedUsd: z.number().min(0), opening: z.union([z.literal(1), z.literal(2)]) }).partial().parse(input);
  // Another opening is another file of the same video.
  const opening = p.shortId ? d.opening ?? (p.opening as 1 | 2) : 1; const videoAssetId = p.shortId && d.opening && d.opening !== p.opening ? videoFor(await getShort(db, actor.orgId, p.shortId), d.opening) : p.videoAssetId;
  const title = d.title ?? p.title; const caption = d.caption ?? p.caption; const hashtags = d.hashtags ?? p.hashtags;
  const at = d.scheduledAt === undefined ? p.scheduledAt : d.scheduledAt ? new Date(d.scheduledAt) : null; const armed = d.schedule ?? p.status === 'scheduled';
  if (armed) checkTime(at);
  if (d.targets || d.title !== undefined || d.caption !== undefined || d.schedule) {
    const script = p.shortId ? scriptSchema.safeParse((await getShort(db, actor.orgId, p.shortId).catch(() => null))?.script).data ?? null : null;
    const list = await checkTargets(db, actor.orgId, d.targets ?? now.map((t) => ({ network: t.platform as NetworkId, accountId: t.socialAccountId, title: t.title, caption: t.caption, thread: t.thread })), { title, caption }, videoAssetId, script, armed);
    const total = list.reduce((n, t) => n + t.costUsd, 0); const before = now.reduce((n, t) => n + t.costUsd, 0);
    if (armed && (total > before || p.status !== 'scheduled')) checkCost(total, d.approvedUsd ?? 0);
    for (const t of now) await disarm(db, t);
    await db.delete(publications).where(eq(publications.postId, id));
    await putTargets(db, actor, id, videoAssetId, p.thumbAssetId, list, hashtags);
  } else if (d.hashtags) await db.update(publications).set({ hashtags }).where(eq(publications.postId, id));
  await db.update(posts).set({ title, caption, hashtags, aiMade: d.aiMade ?? p.aiMade, opening, videoAssetId, scheduledAt: at, updatedAt: new Date() }).where(eq(posts.id, id));
  if (armed) await arm(db, actor, id, at!);
  return (await listPosts(db, actor, { ids: [id] }))[0];
}

const ACTIONS = ['now', 'cancel', 'restore', 'retry', 'posted', 'late'] as const;
export async function actOnPost(db: DB, actor: Actor, id: string, action: string, input: unknown) {
  assertCan(actor, 'publish');
  if (!(ACTIONS as readonly string[]).includes(action)) throw notFound('Action');
  const p = await getPost(db, actor.orgId, id); const b = z.object({ targetId: z.string().max(100), url: z.string().trim().max(500), approvedUsd: z.number().min(0) }).partial().parse(input ?? {});
  const list = await targetsOf(db, id); const t = b.targetId ? list.find((x) => x.id === b.targetId) : null; if (b.targetId && !t) throw notFound('Network');
  if (action === 'cancel') {
    for (const x of list) if (OPEN.includes(x.status as TargetStatus)) { await disarm(db, x); await db.update(publications).set({ status: 'canceled', updatedAt: new Date() }).where(eq(publications.id, x.id)); }
    const gone = list.some((x) => ['published', 'processing', 'publishing', 'practiced'].includes(x.status));
    await db.update(posts).set({ status: gone ? 'scheduled' : 'canceled', updatedAt: new Date() }).where(eq(posts.id, id));
  } else if (action === 'restore') {
    if (p.status !== 'canceled') throw badRequest('This post is already in the calendar');
    await db.update(publications).set({ status: 'draft', updatedAt: new Date() }).where(and(eq(publications.postId, id), eq(publications.status, 'canceled')));
    await db.update(posts).set({ status: 'draft', updatedAt: new Date() }).where(eq(posts.id, id));
  } else if (action === 'posted') {
    if (!t || !['ready', 'unsure', 'missed', 'scheduled', 'draft', 'failed'].includes(t.status)) throw badRequest('Nothing to mark');
    const url = b.url && /^https:\/\//.test(b.url) ? b.url : null;
    await disarm(db, t); await db.update(publications).set({ status: 'published', externalUrl: url, error: null, updatedAt: new Date() }).where(eq(publications.id, t.id));
    if (p.status === 'draft') await db.update(posts).set({ status: 'scheduled' }).where(eq(posts.id, id));
  } else { // now, retry, late: send right away, on the owner's press
    const go = t ? [t] : list.filter((x) => OPEN.includes(x.status as TargetStatus) && x.status !== 'unsure' && x.status !== 'ready');
    if (!go.length) throw badRequest('Nothing to send');
    const accs = new Map((await listAccounts(db, actor)).map((a) => [a.id, a]));
    const real = go.filter((x) => x.socialAccountId && accs.get(x.socialAccountId)?.status !== 'practice');
    if (real.length && !(await getPublishSettings(db, actor.orgId)).live) throw badRequest('Posting is switched off');
    const facts = await publishFacts(db, actor.orgId, p.videoAssetId);
    for (const x of go) { const stop = problemsFor(x.platform, facts, x.caption, x.title).find((q) => q.stop); if (stop) throw badRequest(`problem:${stop.what}:${x.platform}`); }
    checkCost(real.reduce((n, x) => n + x.costUsd, 0), b.approvedUsd ?? 0);
    for (const x of go) await arm(db, actor, id, new Date(), x.id);
    if (!t && p.status === 'draft') await db.update(posts).set({ scheduledAt: new Date() }).where(eq(posts.id, id));
  }
  await audit(db, actor, `post.${action}`, { type: 'post', id }, t ? { network: t.platform } : {});
  return (await listPosts(db, actor, { ids: [id] }))[0];
}

// ───────────────────────── Read ─────────────────────────

export async function listPosts(db: DB, actor: Actor, f: { from?: Date; to?: Date; ids?: string[]; shortId?: string } = {}) {
  assertCan(actor, 'project.read');
  const c = [eq(posts.orgId, actor.orgId)];
  if (f.ids) c.push(inArray(posts.id, f.ids.length ? f.ids : ['-']));
  if (f.shortId) c.push(eq(posts.shortId, f.shortId));
  if (f.from && f.to) c.push(or(and(gte(posts.scheduledAt, f.from), lt(posts.scheduledAt, f.to)), isNull(posts.scheduledAt))!);
  const rows = await db.select().from(posts).where(and(...c)).orderBy(asc(posts.scheduledAt), desc(posts.createdAt)).limit(1000);
  const list = rows.length ? await db.select().from(publications).where(inArray(publications.postId, rows.map((r) => r.id))).orderBy(asc(publications.createdAt), asc(publications.id)) : [];
  const names = new Map((await listAccounts(db, actor)).map((a) => [a.id, a]));
  return rows.map(({ orgId: _o, createdBy: _c, ...p }) => {
    const targets = list.filter((t) => t.postId === p.id).map((t) => ({ id: t.id, network: t.platform, accountId: t.socialAccountId, account: t.socialAccountId ? names.get(t.socialAccountId)?.displayName ?? null : null, practice: !!t.socialAccountId && names.get(t.socialAccountId)?.status === 'practice', title: t.title, caption: t.caption, thread: t.thread, hashtags: t.hashtags, status: t.status as TargetStatus, url: t.externalUrl, error: t.error, costUsd: t.costUsd, scheduledAt: t.scheduledAt }));
    return { ...p, state: stateOf(p, targets), targets };
  });
}
/** Everything that still waits for the owner, from any date. */
export async function waitingPosts(db: DB, actor: Actor) {
  const rows = await db.selectDistinct({ id: posts.id }).from(posts).innerJoin(publications, eq(publications.postId, posts.id)).where(and(eq(posts.orgId, actor.orgId), eq(posts.status, 'scheduled'), inArray(publications.status, ['ready', 'missed', 'failed', 'unsure'])));
  return listPosts(db, actor, { ids: rows.map((r) => r.id) });
}
const busyTimes = async (db: DB, orgId: string) => (await db.select({ at: posts.scheduledAt }).from(posts).where(and(eq(posts.orgId, orgId), ne(posts.status, 'canceled'), gte(posts.scheduledAt, new Date(Date.now() - 86_400_000))))).flatMap((r) => (r.at ? [r.at] : []));
export async function suggestTimes(db: DB, actor: Actor, count: number, perDay?: number, from?: string) {
  const s = await getPublishSettings(db, actor.orgId);
  return spread(Math.min(50, Math.max(1, count)), { hours: s.hours, busy: await busyTimes(db, actor.orgId), tz: s.timeZone, perDay, from });
}
/** Finished studio videos that can go into the calendar. */
export async function studioVideos(db: DB, actor: Actor) {
  const rows = await db.select().from(rmShorts).where(and(eq(rmShorts.orgId, actor.orgId), inArray(rmShorts.status, ['review', 'approved']))).orderBy(desc(rmShorts.updatedAt)).limit(60);
  const used = new Set((await db.select({ id: posts.shortId }).from(posts).where(and(eq(posts.orgId, actor.orgId), ne(posts.status, 'canceled')))).map((r) => r.id));
  const sizes = new Map((rows.length ? await db.select().from(assets).where(inArray(assets.id, rows.flatMap((r) => (r.videoAssetId ? [r.videoAssetId] : [])))) : []).map((a) => [a.id, a]));
  // In turns, so that after a few weeks the numbers can say which opening holds people. The owner can always choose the other one.
  const want = (await getPublishSettings(db, actor.orgId)).openings; const [last] = await db.select({ n: posts.opening }).from(posts).where(and(eq(posts.orgId, actor.orgId), ne(posts.status, 'canceled'), isNotNull(posts.shortId))).orderBy(desc(posts.createdAt)).limit(1);
  let turn = last?.n === 1 ? 2 : 1; const alts = new Map((rows.length ? await db.select().from(assets).where(inArray(assets.id, rows.flatMap((r) => (kitOf(r)?.alt ? [kitOf(r)!.alt!.assetId] : ['-'])))) : []).map((x) => [x.id, x]));
  return rows.flatMap((s) => {
    const script = scriptSchema.safeParse(s.script).data; const a = s.videoAssetId ? sizes.get(s.videoAssetId) : null; if (!script || !a) return [];
    const cut = kitOf(s)?.alt ?? null; const second = cut ? alts.get(cut.assetId) : null; let opening: 1 | 2 = 1;
    if (second && !used.has(s.id)) { opening = want === 'first' ? 1 : want === 'second' ? 2 : (turn as 1 | 2); if (want === 'turns') turn = turn === 1 ? 2 : 1; }
    return [{ shortId: s.id, videoAssetId: a.id, thumbAssetId: s.thumbAssetId, name: s.title, approved: s.status === 'approved', used: used.has(s.id), title: script.post.title, caption: script.post.description, hashtags: script.post.hashtags, language: s.language, aiMade: !!s.presenterAssetId || s.voiceMode === 'auto' || s.voiceMode === 'elevenlabs', opening, second: second && cut ? { videoAssetId: second.id, scene: cut.scene, heading: script.scenes[cut.scene]?.heading ?? '', seconds: (second.durationMs ?? 0) / 1000, mb: (second.sizeBytes ?? 0) / 1048576 } : null, thread: threadFor('x', script), texts: textsFor(NETWORKS.map((n) => n.id), { title: script.post.title, caption: script.post.description }, script), facts: { seconds: a.durationMs ? a.durationMs / 1000 : null, width: a.width, height: a.height, mb: (a.sizeBytes ?? 0) / 1048576 } }];
  });
}

// ───────────────────────── Accounts ─────────────────────────

export async function networksView(db: DB, actor: Actor) {
  const accounts = await listAccounts(db, actor); const out = [];
  for (const n of NETWORKS) {
    const o = n.connect === 'oauth' && (OAUTH_PLATFORMS as readonly string[]).includes(n.id) ? (n.id as OAuthPlatform) : null;
    out.push({ id: n.id, redirect: o ? redirectUri(o) : null, appReady: o ? !!(await oauthApp(db, actor.orgId, o)) : false, accounts: accounts.filter((a) => a.platform === n.id).map((a) => ({ id: a.id, name: a.displayName, practice: a.status === 'practice', expiresAt: n.id === 'linkedin' ? a.expiresAt : null })) });
  }
  return out;
}
/** Connects a network that needs no sign-in page, after asking the network itself whether the keys work. */
export async function connectFields(db: DB, actor: Actor, id: string, input: unknown) {
  assertCan(actor, 'publish.accounts');
  if (!isNetwork(id) || network(id).connect !== 'fields') throw notFound('Network');
  const raw = z.record(z.string().max(40), z.string().trim().max(1000)).parse(input); const t: Record<string, string> = {};
  for (const f of network(id).fields ?? []) { if (!raw[f.key]) throw badRequest('Both codes are needed'); t[f.key] = raw[f.key]; }
  const ctx = {}; const c = { credentials: {} }; let name = network(id).name.en; let externalId: string | null = null;
  try {
    if (id === 'telegram') {
      t.channel = /^(@|-?\d)/.test(t.channel) ? t.channel : `@${t.channel.replace(/^https?:\/\/t\.me\//, '')}`;
      const chat = await httpJson<{ result: { title?: string; id: number } }>('telegram', `https://api.telegram.org/bot${encodeURIComponent(t.botToken).replace('%3A', ':')}/getChat?chat_id=${encodeURIComponent(t.channel)}`, c);
      name = chat.result.title ?? t.channel; externalId = String(chat.result.id);
    } else if (id === 'bluesky') { const s = await blueskySession(t, ctx); name = `@${s.handle}`; externalId = s.did; }
    else if (id === 'vimeo') { const me = await httpJson<{ name: string; uri: string }>('vimeo', 'https://api.vimeo.com/me?fields=name,uri', c, { headers: { authorization: `Bearer ${t.accessToken}` } }); name = me.name; externalId = me.uri; }
    else { const me = await httpJson<{ profiles?: Array<{ profile_id: string; username?: string; screenname?: string }> }>('dailymotion', 'https://api.dailymotion.com/v2/me', c, { headers: { authorization: `Bearer ${await dailymotionToken(t, ctx)}` } }); const p = me.profiles?.[0]; if (!p) throw new Error('no profile'); name = p.username ?? p.screenname ?? 'Dailymotion'; externalId = p.profile_id; }
  } catch (e) { throw badRequest(e instanceof ProviderError && e.status === null ? 'The network did not answer' : 'The network did not accept these codes'); }
  await db.insert(socialAccounts).values({ orgId: actor.orgId, platform: id, displayName: name.slice(0, 100), externalId, encryptedTokens: encryptSecret(JSON.stringify(t)), status: 'connected' });
  await audit(db, actor, 'social.connect', undefined, { platform: id, method: 'fields' });
}
/** An account that goes through every step and sends nothing, to see how it all works. */
export async function addPractice(db: DB, actor: Actor, id: string) {
  assertCan(actor, 'publish.accounts');
  if (!isNetwork(id)) throw notFound('Network');
  await db.insert(socialAccounts).values({ orgId: actor.orgId, platform: id, displayName: 'practice', externalId: null, encryptedTokens: null, status: 'practice' });
}

type Signed = Awaited<ReturnType<typeof accountTokens>>;
/** The keys of an account, renewed when they are about to end. Null when the network has to be connected again. */
export async function freshTokens(db: DB, orgId: string, { account: a, tokens }: Signed): Promise<Record<string, string> | null> {
  if (!a.expiresAt || a.expiresAt.getTime() >= Date.now() + 5 * 60_000 || !(OAUTH_PLATFORMS as readonly string[]).includes(a.platform)) return tokens;
  const app = await oauthApp(db, orgId, a.platform as OAuthPlatform); const fresh = app && (await refreshTokens(a.platform as OAuthPlatform, app, tokens));
  if (!fresh) return a.expiresAt.getTime() < Date.now() ? null : tokens;
  await db.update(socialAccounts).set({ encryptedTokens: encryptSecret(JSON.stringify(fresh.tokens)), expiresAt: fresh.expiresAt }).where(eq(socialAccounts.id, a.id));
  return fresh.tokens;
}

// ───────────────────────── The job that sends ─────────────────────────

export async function sendTarget({ db, job, signal, progress }: JobContext): Promise<Record<string, unknown>> {
  const { targetId } = job.payload as { targetId: string };
  const [t] = await db.select().from(publications).where(and(eq(publications.id, targetId), eq(publications.orgId, job.orgId))).limit(1);
  if (!t || t.jobId !== job.id || t.status === 'canceled') return { skipped: true };
  const set = (status: TargetStatus, more: Partial<TargetRow> = {}) => db.update(publications).set({ status, error: null, updatedAt: new Date(), ...more }).where(eq(publications.id, t.id));
  // The studio went down in the middle of an earlier try. Nobody knows what the network got.
  if (t.status === 'publishing') { await set('unsure', { error: 'cut' }); return { unsure: true }; }
  const p = await getPost(db, job.orgId, t.postId!); const st = await getPublishSettings(db, job.orgId);
  const acc = t.socialAccountId ? await accountTokens(db, job.orgId, t.socialAccountId).catch(() => null) : null;
  if (acc?.account.status === 'practice') { await new Promise((r) => setTimeout(r, 800)); await set('practiced'); return { practiced: true }; }
  const late = Date.now() - (t.scheduledAt?.getTime() ?? Date.now());
  if (!t.socialAccountId) { await set('ready'); return { ready: true }; }
  if (!acc) { await set('failed', { error: 'account_gone' }); return { failed: true }; }
  if (!st.live) { await set('missed', { error: 'off' }); return { missed: 'off' }; }
  if (job.attempts <= 1 && late > st.lateMinutes * 60_000) { await set('missed', { error: 'late' }); return { missed: 'late' }; }

  const beat = setInterval(() => { void progress(0.5).catch(() => {}); }, 60_000); // keeps a long upload from being taken for a dead one
  await set('publishing');
  try {
    const a = acc.account; const tokens = await freshTokens(db, job.orgId, acc); if (!tokens) { await set('failed', { error: 'expired' }); return { failed: 'expired' }; }
    const v = await getAsset(db, job.orgId, p.videoAssetId); const thumb = p.thumbAssetId ? await getAsset(db, job.orgId, p.thumbAssetId).catch(() => null) : null;
    const r = await PUBLISHERS[t.platform as NetworkId]!.publish({
      videoPath: await storage().localPath(v.storageKey), thumbnailPath: thumb ? await storage().localPath(thumb.storageKey) : null, title: t.title, caption: t.caption, hashtags: t.hashtags, thread: t.thread, privacy: 'public', account: { externalId: a.externalId, tokens },
      video: { seconds: v.durationMs ? v.durationMs / 1000 : null, width: v.width, height: v.height }, ai: p.aiMade, language: p.language,
    }, { signal });
    await set(r.status === 'published' ? 'published' : 'processing', { externalPostId: r.externalPostId ?? null, externalUrl: r.externalUrl ?? null, error: r.note?.includes('SELF_ONLY') ? 'private' : r.note === 'THREAD_CUT' ? 'thread' : null });
    await recordUsage(db, { orgId: job.orgId, userId: job.createdBy, kind: 'publish.post', quantity: 1, providerId: t.platform, jobId: job.id });
    return { url: r.externalUrl ?? null };
  } catch (e) {
    const err = e as Error & { retryable?: boolean; status?: number | null };
    if (err.name === 'UnsureError') { await set('unsure', { error: err.message.slice(0, 500) }); return { unsure: true }; }
    if (err.retryable !== false && job.attempts < job.maxAttempts && !signal.aborted) { await set('scheduled', { error: err.message.slice(0, 500) }); throw e; }
    await set('failed', { error: err.status === 401 ? 'expired' : err.message.slice(0, 500) });
    return { failed: true };
  } finally { clearInterval(beat); }
}
