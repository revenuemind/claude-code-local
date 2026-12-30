/** Versions for the networks, two openings and the numbers screen. Simulated servers only: no network, no accounts, no cost. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DB } from '../src/lib/db/client';
import { posts, postStats, publications, rmShorts, socialAccounts } from '../src/lib/db/schema';
import { run, FFMPEG, probe } from '../src/lib/media/ffmpeg';
import { x } from '../src/lib/publishing/adapters';
import { costUsd, fullText } from '../src/lib/publishing/networks';
import { READERS } from '../src/lib/publishing/stats';
import { cutOf, makeOpening, picturesPdf, pickOpening, slideText } from '../src/lib/rm/kit';
import { setKit, startKit } from '../src/lib/rm/kit-service';
import * as svc from '../src/lib/rm/posts';
import { savePublishSettings } from '../src/lib/rm/publish-settings';
import { textsFor, threadFor } from '../src/lib/rm/texts';
import type { Script, Timing } from '../src/lib/rm/types';
import { kitOf } from '../src/lib/rm/versions';
import { pullNow, pullNumbers, saveNumber, viewsView } from '../src/lib/rm/views';
import { summarize, type Pub, type Stat } from '../src/lib/rm/views-math';
import { offlineScript } from '../src/lib/rm/writer';
import { encryptSecret } from '../src/lib/security/crypto';
import { createAssetFromFile } from '../src/lib/services/assets';
import type { Actor } from '../src/lib/services/context';
import { testActor, testDb } from './helpers';

const TZ = 'Asia/Jerusalem';
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const server = (fn: (url: string, init: RequestInit) => Response) => { const log: string[] = []; return { log, f: (async (u: string | URL, init: RequestInit = {}) => { log.push(String(u)); return fn(String(u), init); }) as unknown as typeof fetch }; };
const base = offlineScript('לקוח משאיר פרטים באתר. אחרי שעה 37% כבר אצל מתחרה. סוכן קולי חוזר תוך דקה. כתבו לנו בתגובות.', 'he');
const script: Script = { ...base, post: { ...base.post, title: 'כותרת', description: 'תיאור', hashtags: ['#א', '#ב', '#ג', '#ד', '#ה', '#ו', '#ז'], instagram: 'לאינסטגרם', tiktok: 'לטיקטוק', facebook: 'לפייסבוק', brief: 'קצר', linkedin: 'ללינקדאין', xThread: ['ראשון', 'שני', 'שלישי'] } };

describe('a text for every network', () => {
  it('gives each network its own words, and falls back to the shared ones', () => {
    const t = textsFor(['youtube', 'instagram', 'tiktok', 'facebook', 'linkedin', 'x', 'bluesky', 'threads'], { title: 'כותרת', caption: 'תיאור' }, script);
    expect([t.instagram.caption, t.tiktok.caption, t.facebook.caption, t.linkedin.caption, t.x.caption, t.bluesky.caption, t.threads.caption]).toEqual(['לאינסטגרם', 'לטיקטוק', 'לפייסבוק', 'ללינקדאין', 'ראשון', 'קצר', 'קצר']);
    expect(t.youtube).toEqual({ title: 'כותרת', caption: 'תיאור' });
    // A script written before this version has none of these fields.
    const old = textsFor(['instagram'], { title: 'כותרת', caption: 'תיאור' }, { ...script, post: { ...script.post, instagram: '' } }); expect(old.instagram.caption).toContain('תיאור');
    expect(threadFor('x', script)).toEqual(['שני', 'שלישי']); expect(threadFor('linkedin', script)).toEqual([]);
  });
  it('never sends more hashtags than a network takes, and counts the whole thread in the price', () => {
    const tags = script.post.hashtags; const n = (id: string) => fullText(id, { caption: 'טקסט', hashtags: tags }).split('#').length - 1;
    expect([n('instagram'), n('linkedin'), n('x')]).toEqual([5, 3, 1]);
    expect(costUsd('x', 'א', ['ב', 'ג'])).toBeCloseTo(0.045); expect(costUsd('instagram', 'א', ['ב'])).toBe(0);
  });
  it('X continues as replies, and a thread that breaks is said and never sent again', async () => {
    const file = path.join(os.tmpdir(), `x-${process.pid}.mp4`); fs.writeFileSync(file, Buffer.alloc(100));
    const input = { videoPath: file, title: '', caption: 'ראשון', hashtags: [], thread: ['שני', 'שלישי'], privacy: 'public' as const, account: { externalId: '1', tokens: { accessToken: 'a' } }, video: { seconds: 30, width: 1080, height: 1920 } };
    const go = async (breakAt: number) => { let n = 0; const sent: Array<{ text: string; reply?: { in_reply_to_tweet_id: string } }> = [];
      const s = server((u, i) => { if (!u.endsWith('/tweets')) return json({ data: { id: 'm' } }); n++; if (n === breakAt) return json({}, 503); sent.push(JSON.parse(String(i.body))); return json({ data: { id: `t${n}` } }); });
      return { r: await x.publish(input, { fetch: s.f }), sent }; };
    const ok = await go(0); expect(ok.sent.map((t) => t.reply?.in_reply_to_tweet_id)).toEqual([undefined, 't1', 't2']); expect(ok.r).toMatchObject({ status: 'published', externalPostId: 't1' }); expect(ok.r.note).toBeUndefined();
    const cut = await go(3); expect(cut.sent).toHaveLength(2); expect(cut.r).toMatchObject({ status: 'published', externalPostId: 't1', note: 'THREAD_CUT' });
    fs.rmSync(file);
  });
});

describe('the second opening and the pictures', () => {
  const words = (s: number, e: number) => { const n = 6; const d = (e - s) / n; return Array.from({ length: n }, (_, i) => ({ text: i === 3 ? 'סוף.' : 'מילה', start: s + i * d, end: s + (i + 1) * d })); };
  const timing = { source: 'estimate', durationMs: 16_000, scenes: [[0, 3000], [3000, 6000], [6000, 14_000], [14_000, 16_000]].map(([start, end]) => ({ start, end, words: words(start, end) })) } as unknown as Timing;
  it('starts at the start of a scene and ends at the end of a sentence, under five seconds', () => {
    const c = cutOf(timing, 2)!; expect(c.from).toBe(6000); expect(c.to - c.from).toBeLessThanOrEqual(4600); expect(timing.scenes[2].words.some((w) => Math.abs(w.end + 80 - c.to) < 1)).toBe(true);
    expect(cutOf(timing, 1)).toMatchObject({ from: 3000, to: 5840 }); expect(cutOf(timing, 9)).toBeNull();
  });
  it('never picks the first scene or the ending', () => {
    const s = { ...script, scenes: [...script.scenes, ...script.scenes].slice(0, 4) }; const p = pickOpening(s, timing)!; expect([1, 2]).toContain(p.scene);
    expect(pickOpening({ ...s, scenes: s.scenes.slice(0, 2) }, { ...timing, scenes: timing.scenes.slice(0, 2) })).toBeNull();
  });
  it('puts the moment in front of the whole video, with sound', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'open-')); const a = path.join(dir, 'a.mp4'); const b = path.join(dir, 'b.mp4');
    await run(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=270x480:r=30:d=8', '-f', 'lavfi', '-i', 'sine=d=8', '-shortest', '-pix_fmt', 'yuv420p', a], { timeoutMs: 60_000 });
    await makeOpening(a, { scene: 1, from: 3000, to: 5000 }, b); const p = await probe(b);
    expect(Math.abs((p.durationMs ?? 0) - 10_000)).toBeLessThan(200); expect(p.width).toBe(270); expect(p.hasAudio).toBe(true);
    // The 3D style: the same length, and the first picture is the one after the scene before has left. Half of this video is black, up to 3.3 s.
    const c = path.join(dir, 'c.mp4'); const d = path.join(dir, 'd.mp4'); await run(FFMPEG, ['-y', '-v', 'error', '-i', a, '-vf', "drawbox=t=fill:color=black:enable='lt(t,3.3)'", '-c:a', 'copy', c], { timeoutMs: 60_000 });
    await makeOpening(c, { scene: 1, from: 3000, to: 5000 }, d, undefined, null, 'depth-avatar'); expect(Math.abs(((await probe(d)).durationMs ?? 0) - 10_000)).toBeLessThan(200);
    const png = path.join(dir, 'd.png'); await run(FFMPEG, ['-y', '-v', 'error', '-i', d, '-frames:v', '1', png], { timeoutMs: 60_000 }); const { default: sharp } = await import('sharp'); expect((await sharp(png).extract({ left: 0, top: 0, width: 270, height: 440 }).stats()).channels[0].mean).toBeGreaterThan(60);
    fs.rmSync(dir, { recursive: true });
  }, 60_000);
  it('makes a file that opens as a PDF, one page for each picture', () => {
    const pdf = picturesPdf([Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.from([0xff, 0xd8, 0xff, 0xd9])]).toString('latin1');
    expect(pdf.startsWith('%PDF-1.')).toBe(true); expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(2); expect(pdf).toMatch(/startxref\n\d+\n%%EOF\s*$/);
    const at = Number(pdf.match(/startxref\n(\d+)/)![1]); expect(pdf.slice(at, at + 4)).toBe('xref');
  });
  it('puts whole sentences on a picture, as many as it can carry', () => {
    expect(slideText('משפט אחד. משפט שני.')).toBe('משפט אחד. משפט שני.'); const cut = slideText(`${'מילה '.repeat(20).trim()}. ${'עוד '.repeat(30).trim()}.`); expect(cut.length).toBeLessThanOrEqual(171); expect(cut.endsWith('מילה.')).toBe(true);
  });
});

describe('numbers from the networks', () => {
  const out = (id: string, url: string | null = null) => ({ id, url });
  it('reads what each network gives, and leaves empty what it does not', async () => {
    const yt = server(() => json({ items: [{ id: 'a', statistics: { viewCount: '1200', likeCount: '30', commentCount: '4' } }] }));
    expect(await READERS.youtube!([out('a'), out('gone')], { accessToken: 't' }, { fetch: yt.f })).toEqual(new Map([['a', { views: 1200, likes: 30, comments: 4, shares: null }]])); expect(yt.log).toHaveLength(1);
    const ig = server(() => json({ data: [{ name: 'views', values: [{ value: 90 }] }, { name: 'likes', values: [{ value: 3 }] }, { name: 'comments', values: [{ value: 0 }] }] }));
    expect((await READERS.instagram!([out('1')], { accessToken: 't' }, { fetch: ig.f })).get('1')).toEqual({ views: 90, likes: 3, comments: 0, shares: null });
    const fb = server((u) => json({ data: [{ name: new URL(u).searchParams.get('metric'), values: [{ value: 55 }] }] }));
    expect((await READERS.facebook!([out('1', 'https://www.facebook.com/reel/1'), out('2', 'https://www.facebook.com/x/videos/2')], { accessToken: 't' }, { fetch: fb.f })).get('2')!.views).toBe(55); expect(fb.log[0]).toContain('fb_reels_total_plays'); expect(fb.log[1]).toContain('total_video_views');
    const bs = server(() => json({ posts: [{ uri: 'at://1', likeCount: 5, replyCount: 1, repostCount: 2 }] }));
    expect((await READERS.bluesky!([out('at://1')], {}, { fetch: bs.f })).get('at://1')).toEqual({ views: null, likes: 5, comments: 1, shares: 2 });
    const xs = server(() => json({ data: [{ id: '7', public_metrics: { impression_count: 800, like_count: 1, reply_count: 0, retweet_count: 0 } }] }));
    expect((await READERS.x!([out('7')], { accessToken: 't' }, { fetch: xs.f })).get('7')!.views).toBe(800);
  });
  it('goes on when one post was deleted, and says so when all of them fail', async () => {
    const s = server((u) => (u.includes('/bad/') ? json({}, 400) : json({ data: [{ name: 'views', values: [{ value: 7 }] }] })));
    expect((await READERS.instagram!([out('bad'), out('ok')], { accessToken: 't' }, { fetch: s.f })).size).toBe(1);
    await expect(READERS.instagram!([out('bad')], { accessToken: 't' }, { fetch: s.f })).rejects.toThrow();
  });
});

describe('what the numbers say', () => {
  const now = Date.parse('2026-12-27T12:00:00Z'); const at = (d: number, h = 10) => new Date(Date.UTC(2026, 11, 27 - d, h)).toISOString(); const day = (d: number) => `2026-12-${String(27 - d).padStart(2, '0')}`;
  const pub = (id: string, o: Partial<Pub> = {}): Pub => ({ id, postId: id, network: 'youtube', account: true, at: at(10), url: null, title: id, thumb: null, opening: 1, shortId: id, ...o });
  const stat = (id: string, d: number, views: number | null, o: Partial<Stat> = {}): Stat => ({ publicationId: id, day: day(d), views, likes: null, comments: null, shares: null, source: 'network', ...o });
  it('says nothing when there is nothing', () => {
    const s = summarize([], [], { now, tz: TZ }); expect(s).toMatchObject({ total: null, week: null, counted: 0, videos: [], networks: [], top: [], hours: null }); expect(s.openings.enough).toBe(false);
    expect(summarize([pub('a')], [], { now, tz: TZ })).toMatchObject({ total: null, week: null, counted: 0 });
  });
  it('adds up the newest number of every network, never the same day twice', () => {
    const s = summarize([pub('a', { postId: 'p' }), pub('b', { postId: 'p', network: 'tiktok', account: false })], [stat('a', 9, 100), stat('a', 1, 250), stat('b', 0, 40, { source: 'hand' })], { now, tz: TZ });
    expect(s.total).toBe(290); expect(s.videos).toHaveLength(1); expect(s.videos[0].nets.map((n) => [n.network, n.views, n.how, n.source])).toEqual([['youtube', 250, 'network', 'network'], ['tiktok', 40, 'hand', 'hand']]);
    expect(s.networks.map((n) => n.views)).toEqual([250, 40]);
  });
  it('knows the week only when it was looked at a week ago, or when the video is new', () => {
    expect(summarize([pub('a')], [stat('a', 8, 100), stat('a', 0, 160)], { now, tz: TZ }).week).toBe(60);
    expect(summarize([pub('a')], [stat('a', 0, 160)], { now, tz: TZ }).week).toBeNull();
    const s = summarize([pub('new', { at: at(2) }), pub('old')], [stat('new', 0, 70), stat('old', 8, 5), stat('old', 0, 9)], { now, tz: TZ }); expect(s.week).toBe(74); expect(s.top).toEqual(['new', 'old']);
  });
  it('compares hours only with enough videos, each against its own network', () => {
    const many = [0, 1, 2, 3, 4, 5].map((i) => pub(`v${i}`, { at: at(5 + i, i % 2 ? 10 : 17), network: i < 3 ? 'youtube' : 'tiktok' }));
    // 12:00 does twice as well as 19:00 on both, though TikTok's numbers are a hundred times bigger.
    const stats = many.map((p, i) => stat(p.id, 0, (i % 2 ? 200 : 100) * (i < 3 ? 1 : 100)));
    const s = summarize(many, stats, { now, tz: TZ }); expect(s.hours!.map((h) => h.hour)).toEqual(['12:00', '19:00']); expect(s.hours![0].times).toBeGreaterThan(s.hours![1].times);
    const few = summarize(many.slice(0, 4), stats, { now, tz: TZ }); expect(few.hours).toBeNull(); expect(few.hoursNeed).toBe(2);
    expect(summarize(many.map((p) => ({ ...p, at: at(1) })), stats, { now, tz: TZ }).hoursNeed).toBe(6); // younger than two days
  });
  it('compares the two openings only after five of each', () => {
    const p = Array.from({ length: 10 }, (_, i) => pub(`o${i}`, { opening: i < 5 ? 1 : 2 })); const st = p.map((x, i) => stat(x.id, 0, i < 5 ? 100 : 300));
    const s = summarize(p, st, { now, tz: TZ }).openings; expect(s).toMatchObject({ enough: true, first: { n: 5, times: 0.5 }, second: { n: 5, times: 1.5 } });
    expect(summarize(p.slice(0, 9), st, { now, tz: TZ }).openings.enough).toBe(false);
  });
});

describe('in the studio', () => {
  let db: DB; let close: () => Promise<void>; let actor: Actor; let video: string; let second: string; let yt: string; let xa: string; let practice: string; let shorts: string[];
  const put = async (o: Partial<typeof publications.$inferInsert> & { platform: string }) => {
    const [p] = await db.insert(posts).values({ orgId: actor.orgId, videoAssetId: video, title: 'סרטון שעלה', caption: 'c', status: 'scheduled' }).returning();
    return (await db.insert(publications).values({ orgId: actor.orgId, postId: p.id, title: 't', caption: 'c', status: 'published', ...o }).returning())[0].id;
  };
  beforeAll(async () => {
    ({ db, close } = await testDb()); actor = await testActor(db);
    const make = async (sec: number) => { const f = path.join(os.tmpdir(), `ver-${process.pid}-${sec}.mp4`); await run(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=blue:s=180x320:d=${sec}`, '-pix_fmt', 'yuv420p', f], { timeoutMs: 60_000 }); const a = await createAssetFromFile(db, { orgId: actor.orgId, name: 'v.mp4', filePath: f, mimeType: 'video/mp4', kind: 'video', source: 'render' }); fs.rmSync(f); return a.id; };
    video = await make(4); second = await make(6);
    const acc = async (platform: string, status = 'connected') => (await db.insert(socialAccounts).values({ orgId: actor.orgId, platform, displayName: platform, externalId: '1', status, encryptedTokens: encryptSecret(JSON.stringify({ accessToken: 'a' })) }).returning())[0].id;
    yt = await acc('youtube'); xa = await acc('x'); practice = await acc('instagram', 'practice');
    shorts = (await db.insert(rmShorts).values(['a', 'b', 'c'].map((t) => ({ orgId: actor.orgId, status: 'review', title: t, inputKind: 'script', script, videoAssetId: video }))).returning()).map((s) => s.id);
    process.env.RM_EXPORT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'exp-'));
  });
  afterAll(async () => { fs.rmSync(process.env.RM_EXPORT_DIR!, { recursive: true, force: true }); delete process.env.RM_EXPORT_DIR; await close(); });

  it('offers the second opening only when it is there, in turns, and sends that file', async () => {
    expect((await svc.studioVideos(db, actor)).every((v) => v.opening === 1 && v.second === null)).toBe(true);
    await expect(svc.createPosts(db, actor, { posts: [{ shortId: shorts[0], opening: 2, title: 't', caption: 'c', targets: [{ network: 'youtube' }] }], schedule: false })).rejects.toThrow('not ready');
    for (const id of shorts) await setKit(db, id, { of: video, state: 'ready', at: '', slides: [], pdf: null, alt: { scene: 1, from: 0, to: 2000, assetId: second } });
    const list = await svc.studioVideos(db, actor); expect(new Set(list.map((v) => v.opening))).toEqual(new Set([1, 2])); expect(list[0].second).toMatchObject({ videoAssetId: second, scene: 1, seconds: 6 }); expect(list[0].thread).toEqual(['שני', 'שלישי']);
    const [p] = await svc.createPosts(db, actor, { posts: [{ shortId: shorts[0], opening: 2, title: 't', caption: 'c', targets: [{ network: 'x', thread: ['המשך'] }] }], schedule: false });
    expect([p.videoAssetId, p.opening, p.targets[0].thread]).toEqual([second, 2, ['המשך']]);
    const back = await svc.updatePost(db, actor, p.id, { opening: 1 }); expect([back.videoAssetId, back.opening, back.targets[0].thread]).toEqual([video, 1, ['המשך']]);
    await savePublishSettings(db, actor, { openings: 'first' }); expect((await svc.studioVideos(db, actor)).every((v) => v.opening === 1)).toBe(true);
    await savePublishSettings(db, actor, { openings: 'second' }); expect((await svc.studioVideos(db, actor)).filter((v) => !v.used).every((v) => v.opening === 2)).toBe(true); await savePublishSettings(db, actor, { openings: 'turns' });
  });
  it('makes the versions of the video that is on the screen, not of an older one', async () => {
    const s = await startKit(db, actor, shorts[1]); expect(kitOf(s)).toMatchObject({ state: 'making', of: video, slides: [], alt: null });
    await expect(startKit(db, actor, shorts[1], 99)).rejects.toThrow();
    await db.update(rmShorts).set({ videoAssetId: second }).where(eq(rmShorts.id, shorts[1])); expect(kitOf((await db.select().from(rmShorts).where(eq(rmShorts.id, shorts[1])))[0])).toBeNull();
  });
  it('is empty and says why, until a video really goes out', async () => {
    await put({ platform: 'instagram', socialAccountId: practice, externalPostId: 'p', status: 'published' });
    const v = await viewsView(db, actor); expect(v.videos).toHaveLength(0); expect([v.total, v.live, v.connected.includes('instagram')]).toEqual([null, false, false]);
  });
  it('takes numbers from the network once a day, by hand where there is none, and never mixes the two', async () => {
    const a = await put({ platform: 'youtube', socialAccountId: yt, externalPostId: 'vid' }); const hand = await put({ platform: 'tiktok' });
    let n = 100; const s = server(() => json({ items: [{ id: 'vid', statistics: { viewCount: String((n += 50)) } }] }));
    expect((await pullNumbers(db, actor.orgId, { fetch: s.f })).errors).toEqual({}); await pullNumbers(db, actor.orgId, { fetch: s.f });
    expect((await db.select().from(postStats).where(eq(postStats.publicationId, a))).map((r) => r.views)).toEqual([200]);
    await expect(saveNumber(db, actor, { id: a, views: 9_999 })).rejects.toThrow(); await saveNumber(db, actor, { id: hand, views: 40 });
    const v = await viewsView(db, actor); expect(v.total).toBe(240); expect(v.videos).toHaveLength(2);
    await saveNumber(db, actor, { id: hand, views: null }); expect((await viewsView(db, actor)).total).toBe(200);
    const byHand = await put({ platform: 'youtube', socialAccountId: yt }); await saveNumber(db, actor, { id: byHand, views: 7 }); expect((await viewsView(db, actor)).total).toBe(207); // posted by the owner after the studio could not
    await saveNumber(db, actor, { id: byHand, views: null }); await expect(saveNumber(db, await testActor(db), { id: hand, views: 5 })).rejects.toThrow('not found');
  });
  it('reads X only after the price was approved', async () => {
    await put({ platform: 'x', socialAccountId: xa, externalPostId: '7' }); const s = server((u) => (u.includes('api.x.com') ? json({ data: [{ id: '7', public_metrics: { impression_count: 5 } }] }) : json({ items: [] })));
    await pullNumbers(db, actor.orgId, { fetch: s.f }); expect(s.log.some((u) => u.includes('api.x.com'))).toBe(false);
    const { paid } = await viewsView(db, actor); expect(paid).toEqual({ posts: 1, usd: 0.005 }); await expect(pullNow(db, actor, { paid: true })).rejects.toThrow('cost:0.005');
    await pullNumbers(db, actor.orgId, { fetch: s.f, paid: true }); expect(s.log.filter((u) => u.includes('api.x.com'))).toHaveLength(1);
  });
  it('says which network did not answer and keeps the last numbers', async () => {
    const before = (await viewsView(db, actor)).total; const s = server(() => json({}, 403)); await pullNumbers(db, actor.orgId, { fetch: s.f });
    const v = await viewsView(db, actor); expect(v.errors.youtube).toBe('scope'); expect(v.total).toBe(before);
  });
});

describe('an existing studio is updated', () => {
  it('keeps every video, post and setting', async () => {
    const pg = new PGlite('memory://'); const dir = 'drizzle'; const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(); const i = files.findIndex((f) => f.startsWith('0004'));
    const apply = async (f: string) => { for (const q of fs.readFileSync(path.join(dir, f), 'utf8').split('--> statement-breakpoint')) if (q.trim()) await pg.exec(q); };
    for (const f of files.slice(0, i)) await apply(f);
    const fill = async (table: string, given: Record<string, unknown>) => {
      const cols = (await pg.query<{ column_name: string; data_type: string }>(`select column_name, data_type from information_schema.columns where table_name = $1 and is_nullable = 'NO' and column_default is null`, [table])).rows;
      const row: Record<string, unknown> = Object.fromEntries(cols.map((c) => [c.column_name, c.data_type === 'integer' ? 1 : c.data_type.startsWith('timestamp') ? '2026-12-01' : c.data_type === 'jsonb' ? '{}' : c.data_type === 'boolean' ? false : 'x'])); Object.assign(row, given); const k = Object.keys(row);
      await pg.query(`insert into "${table}" (${k.map((c) => `"${c}"`).join(',')}) values (${k.map((_, n) => `$${n + 1}`).join(',')})`, Object.values(row));
    };
    await pg.exec("set session_replication_role = 'replica'");
    await fill('rm_shorts', { id: 's1', title: 'סרטון ישן' }); await fill('posts', { id: 'p1', title: 'פוסט ישן', short_id: 's1' }); await fill('publications', { id: 't1', post_id: 'p1', caption: 'טקסט' });
    for (const f of files.slice(i)) await apply(f);
    expect((await pg.query('select title, kit from rm_shorts')).rows).toEqual([{ title: 'סרטון ישן', kit: null }]); expect((await pg.query('select title, opening from posts')).rows).toEqual([{ title: 'פוסט ישן', opening: 1 }]); expect((await pg.query('select caption, thread from publications')).rows).toEqual([{ caption: 'טקסט', thread: [] }]);
    await pg.close();
  });
});
