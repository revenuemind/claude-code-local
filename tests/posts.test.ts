/** The posting calendar: hours, approval, the main switch, late posts, no double posts, and every network against a simulated server. No network, no accounts. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DB } from '../src/lib/db/client';
import { jobs, publications, rmShorts, socialAccounts } from '../src/lib/db/schema';
import { Worker } from '../src/lib/jobs/worker';
import { FFMPEG, run } from '../src/lib/media/ffmpeg';
import { bluesky, dailymotion, facebook, instagram, linkedin, PUBLISHERS, tagFacets, telegram, UnsureError, vimeo, x, youtube, type PublishInput } from '../src/lib/publishing/adapters';
import { costUsd, fitText, lettersIn, NETWORKS, problemsFor } from '../src/lib/publishing/networks';
import { authorizationUrl, challengeFor, exchangeCode } from '../src/lib/publishing/oauth';
import { addDays, dayOf, DEFAULT_HOURS, moment, monthDays, slotsOf, spread, timeOf } from '../src/lib/rm/calendar';
import * as svc from '../src/lib/rm/posts';
import { getPublishSettings, oauthApp, saveOauthApp, savePublishSettings } from '../src/lib/rm/publish-settings';
import { offlineScript } from '../src/lib/rm/writer';
import { encryptSecret } from '../src/lib/security/crypto';
import { createAssetFromFile, getAsset } from '../src/lib/services/assets';
import type { Actor } from '../src/lib/services/context';
import { testActor, testDb } from './helpers';

const TZ = 'Asia/Jerusalem';
const json = (o: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(o), { status: 200, ...init, headers: { 'content-type': 'application/json', ...(init.headers as object) } });

describe('posting hours', () => {
  it('turns a day and a time in Israel into the right moment, summer and winter', () => {
    expect(moment('2026-12-28', '19:00', TZ).toISOString()).toBe('2026-12-28T17:00:00.000Z');
    expect(moment('2026-07-01', '19:00', TZ).toISOString()).toBe('2026-07-01T16:00:00.000Z');
    expect([dayOf('2026-12-28T22:30:00Z', TZ), timeOf('2026-12-28T22:30:00Z', TZ)]).toEqual(['2026-12-29', '00:30']);
    // The night the clock moves forward: 02:30 does not exist and becomes a real moment.
    expect(Number.isNaN(moment('2027-03-26', '02:30', TZ).getTime())).toBe(false);
  });
  it('shows whole weeks from Sunday', () => {
    const m = monthDays('2027-01'); expect(m[0]).toBe('2026-12-27'); expect(m.length % 7).toBe(0); expect(m).toContain('2027-01-31');
  });
  it('spreads videos over free hours, skips taken ones and keeps the daily limit', () => {
    const now = Date.parse('2026-12-27T08:00:00Z'); const busy = [moment('2026-12-27', '12:00', TZ)];
    const all = spread(3, { hours: DEFAULT_HOURS, busy, tz: TZ, now }).map((t) => `${dayOf(t, TZ)} ${timeOf(t, TZ)}`);
    expect(all).toEqual(['2026-12-27 19:00', '2026-12-28 12:00', '2026-12-28 19:00']);
    expect(spread(3, { hours: DEFAULT_HOURS, busy, tz: TZ, now, perDay: 1 }).map((t) => dayOf(t, TZ))).toEqual(['2026-12-28', '2026-12-29', '2026-12-30']);
    expect(spread(2, { hours: { ...DEFAULT_HOURS, 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }, busy, tz: TZ, now })).toEqual([]);
    expect(slotsOf(['2026-12-27'], DEFAULT_HOURS, busy, TZ, now).map((s) => s.taken)).toEqual([true, false]);
  });
});

describe('texts and limits', () => {
  it('counts letters the way X and Bluesky do, and cuts at a word', () => {
    expect(lettersIn('x', 'שלום https://example.com/a/very/long/link')).toBe(5 + 23);
    expect(lettersIn('x', '👍')).toBe(2); expect(lettersIn('bluesky', '👨‍👩‍👧')).toBe(1);
    const long = 'מילה '.repeat(100); const cut = fitText('x', long); expect(lettersIn('x', cut)).toBeLessThanOrEqual(280); expect(cut.endsWith('מילה…')).toBe(true);
  });
  it('knows what costs money: only X, and more with a link', () => {
    expect(costUsd('x', 'שלום')).toBe(0.015); expect(costUsd('x', 'ראו revenue-mind.com')).toBe(0.2);
    expect(NETWORKS.filter((n) => costUsd(n.id, 'a https://b.co') > 0).map((n) => n.id)).toEqual(['x']);
  });
  it('stops a video that the network would refuse', () => {
    const v = { seconds: 45, width: 1080, height: 1920, mb: 60 };
    expect(problemsFor('telegram', v, 'a', '')).toEqual([{ what: 'too_big', stop: true }]);
    expect(problemsFor('x', { ...v, seconds: 200 }, 'a', '')[0].what).toBe('too_long');
    expect(problemsFor('youtube', { ...v, width: 1920, height: 1080 }, 'a', 'T')).toEqual([{ what: 'not_vertical', stop: false }]);
  });
  it('has every network described in both languages', () => {
    expect(NETWORKS).toHaveLength(18);
    for (const n of NETWORKS) { expect(n.open).toMatch(/^https:\/\//); if (n.how === 'api') { expect(PUBLISHERS[n.id], n.id).toBeTruthy(); expect(n.steps?.he.length).toBe(n.steps?.en.length); expect(n.fields?.length).toBeGreaterThan(0); } }
  });
});

describe('every network against a simulated server', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nets-')); const file = path.join(dir, 'v.mp4'); fs.writeFileSync(file, Buffer.alloc(9 * 1024 * 1024, 7));
  beforeAll(() => { process.env.PUBLISH_POLL_MS = '1'; }); afterAll(() => { delete process.env.PUBLISH_POLL_MS; fs.rmSync(dir, { recursive: true }); });
  const input = (tokens: Record<string, string> = { accessToken: 'at' }, more: Partial<PublishInput> = {}): PublishInput => ({ videoPath: file, title: 'כותרת', caption: 'טקסט (חשוב)', hashtags: ['#סוכן'], privacy: 'public', account: { externalId: '42', tokens }, video: { seconds: 40, width: 1080, height: 1920 }, ai: true, ...more });
  const server = (rules: Array<[RegExp, (n: number, init: RequestInit, url: string) => Response]>) => {
    const log: string[] = []; const bodies: Record<string, unknown[]> = {}; const seen = new Map<RegExp, number>();
    const f = (async (u: string | URL, init: RequestInit = {}) => {
      const url = String(u); const key = `${init.method ?? 'GET'} ${url.split('?')[0]}`; log.push(key);
      (bodies[key] ??= []).push(typeof init.body === 'string' ? JSON.parse(init.body.startsWith('{') ? init.body : '{}') : init.body);
      for (const [re, fn] of rules) if (re.test(`${init.method ?? 'GET'} ${url}`)) { const n = seen.get(re) ?? 0; seen.set(re, n + 1); return fn(n, init, url); }
      return new Response('unexpected', { status: 418 });
    }) as unknown as typeof fetch;
    return { f, log, bodies };
  };

  it('YouTube marks AI, cleans the text and returns a Shorts link', async () => {
    const s = server([[/POST .*uploadType=resumable/, () => new Response('', { headers: { location: 'https://up/1' } })], [/PUT https:\/\/up\/1/, () => json({ id: 'v1' })]]);
    const r = await youtube.publish(input(undefined, { title: 'a <b>' }), { fetch: s.f });
    expect(r.externalUrl).toBe('https://www.youtube.com/shorts/v1');
    expect(s.bodies['POST https://www.googleapis.com/upload/youtube/v3/videos'][0]).toMatchObject({ snippet: { title: 'a b' }, status: { containsSyntheticMedia: true, privacyStatus: 'public' } });
  });
  it('Instagram waits until the video is ready and never publishes one that is not', async () => {
    const rules = (ok: boolean): Parameters<typeof server>[0] => [[/POST .*\/42\/media$/, () => json({ id: 'c1' })], [/POST https:\/\/rupload/, () => json({ success: true })], [/GET .*status_code/, (n) => json({ status_code: ok && n > 1 ? 'FINISHED' : 'IN_PROGRESS' })], [/POST .*media_publish/, () => json({ id: 'p1' })], [/GET .*permalink/, () => json({ permalink: 'https://www.instagram.com/reel/abc/' })]];
    const good = server(rules(true)); expect((await instagram.publish(input(), { fetch: good.f })).externalUrl).toBe('https://www.instagram.com/reel/abc/');
    const bad = server(rules(false)); await expect(instagram.publish(input(), { fetch: bad.f })).rejects.toThrow(/still being processed/); expect(bad.log.some((l) => l.includes('media_publish'))).toBe(false);
  });
  it('Facebook posts a reel in three steps', async () => {
    const s = server([[/POST .*video_reels/, (n) => json(n ? { success: true } : { video_id: '9', upload_url: 'https://rupload/9' })], [/POST https:\/\/rupload\/9/, () => json({})]]);
    expect((await facebook.publish(input(), { fetch: s.f })).externalUrl).toBe('https://www.facebook.com/reel/9'); expect(s.log).toHaveLength(3);
  });
  it('LinkedIn uploads in parts, escapes the text, and falls back to the older calls', async () => {
    const s = server([[/initializeUpload/, () => json({ value: { video: 'urn:li:video:1', uploadToken: '', uploadInstructions: [{ uploadUrl: 'https://li/1', firstByte: 0, lastByte: 4194303 }, { uploadUrl: 'https://li/2', firstByte: 4194304, lastByte: 9437183 }] } })], [/PUT https:\/\/li\//, (n) => new Response('', { headers: { etag: `"e${n}"` } })], [/finalizeUpload/, () => json({})], [/GET .*rest\/videos/, () => json({ status: 'AVAILABLE' })], [/POST .*rest\/posts/, () => new Response('', { status: 201, headers: { 'x-restli-id': 'urn:li:share:5' } })]]);
    expect((await linkedin.publish(input(), { fetch: s.f })).externalUrl).toContain('urn:li:share:5');
    expect(s.bodies['POST https://api.linkedin.com/rest/videos'][1]).toEqual({ finalizeUploadRequest: { video: 'urn:li:video:1', uploadToken: '', uploadedPartIds: ['e0', 'e1'] } });
    expect((s.bodies['POST https://api.linkedin.com/rest/posts'][0] as { commentary: string }).commentary).toBe('טקסט \\(חשוב\\)\n\n#סוכן');
    const old = server([[/initializeUpload/, () => new Response('no', { status: 403 })], [/registerUpload/, () => json({ value: { asset: 'urn:li:digitalmediaAsset:1', uploadMechanism: { m: { uploadUrl: 'https://li/old' } } } })], [/PUT/, () => new Response('', { status: 201 })], [/ugcPosts/, () => new Response('{}', { status: 201, headers: { 'x-restli-id': 'urn:li:ugcPost:7' } })]]);
    expect((await linkedin.publish(input(), { fetch: old.f })).externalUrl).toContain('ugcPost:7');
  });
  it('X sends the parts in order and posts once the video is processed', async () => {
    const s = server([[/initialize/, () => json({ data: { id: 'm1' } })], [/append/, () => new Response(null, { status: 204 })], [/finalize/, () => json({ data: { processing_info: { state: 'pending' } } })], [/command=STATUS/, () => json({ data: { processing_info: { state: 'succeeded' } } })], [/tweets/, () => json({ data: { id: 't1' } }, { status: 201 })]]);
    expect((await x.publish(input(), { fetch: s.f })).externalUrl).toBe('https://x.com/i/web/status/t1');
    const parts = s.bodies['POST https://api.x.com/2/media/upload/m1/append'] as FormData[]; expect(parts.map((p) => p.get('segment_index'))).toEqual(['0', '1', '2']);
  });
  it('Telegram returns the link of the message and never shows the bot key', async () => {
    const t = { botToken: '1:SECRET', channel: '@c' };
    const s = server([[/sendVideo/, () => json({ ok: true, result: { message_id: 8, chat: { username: 'c', id: -1001 } } })]]);
    expect((await telegram.publish(input(t), { fetch: s.f })).externalUrl).toBe('https://t.me/c/8');
    const bad = server([[/sendVideo/, () => new Response('bot1:SECRET is wrong', { status: 400 })]]);
    await expect(telegram.publish(input(t), { fetch: bad.f })).rejects.toThrow(/^(?!.*SECRET).*$/s);
  });
  it('Bluesky takes the hashtag places in bytes', async () => {
    expect(tagFacets('שלום #סוכן')[0].index).toEqual({ byteStart: 9, byteEnd: 18 });
    const s = server([[/createSession/, () => json({ did: 'did:plc:a', handle: 'a.b', accessJwt: 'j', didDoc: { service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }] } })], [/getServiceAuth\?aud=did%3Aweb%3Apds\.example/, () => json({ token: 's' })], [/uploadVideo/, () => json({ jobId: 'q' })], [/getJobStatus/, (n) => json({ jobStatus: n ? { jobId: 'q', blob: { $type: 'blob' } } : { jobId: 'q', state: 'JOB_STATE_ENCODING' } })], [/createRecord/, () => json({ uri: 'at://did:plc:a/app.bsky.feed.post/rk' })]]);
    expect((await bluesky.publish(input({ handle: 'a.b', appPassword: 'p' }), { fetch: s.f })).externalUrl).toBe('https://bsky.app/profile/did:plc:a/post/rk');
  });
  it('Vimeo continues a broken upload from where it stopped', async () => {
    const size = fs.statSync(file).size;
    const s = server([[/me\/videos/, () => json({ uri: '/videos/1', link: 'https://vimeo.com/1', upload: { upload_link: 'https://tus/1' } })], [/PATCH/, (n) => (n ? new Response(null, { status: 204, headers: { 'upload-offset': String(size) } }) : new Response('x', { status: 502 }))], [/HEAD/, () => new Response(null, { headers: { 'upload-offset': '5000' } })]]);
    expect((await vimeo.publish(input(), { fetch: s.f })).externalUrl).toBe('https://vimeo.com/1'); expect((s.bodies['PATCH https://tus/1'][1] as Uint8Array).length).toBe(size - 5000);
  });
  it('Dailymotion creates the video in the profile', async () => {
    const s = server([[/v2\/token/, () => json({ access_token: 'z' })], [/upload_sessions/, () => json({ upload_url: 'https://dm/up' })], [/dm\/up/, () => json({ url: 'https://dm/file' })], [/profiles\/42\/videos/, () => json({ video_id: 'k1' }, { status: 201 })]]);
    expect((await dailymotion.publish(input({ clientId: 'a', clientSecret: 'b' }), { fetch: s.f })).externalUrl).toBe('https://www.dailymotion.com/video/k1');
  });
  it('says "not sure" when the last answer is lost, and plain failure when the network says no', async () => {
    const s = (last: () => Response) => server([[/POST .*uploadType=resumable/, () => new Response('', { headers: { location: 'https://up/1' } })], [/PUT/, last]]).f;
    await expect(youtube.publish(input(), { fetch: s(() => { throw new Error('socket closed'); }) })).rejects.toBeInstanceOf(UnsureError);
    await expect(youtube.publish(input(), { fetch: s(() => new Response('quota', { status: 403 })) })).rejects.not.toBeInstanceOf(UnsureError);
  });
  it('signs in with the rules of each network', async () => {
    process.env.RM_LOCAL = '1'; process.env.PORT = '3090'; const app = { clientId: 'id', clientSecret: 'se cret' };
    try {
      expect(challengeFor('tiktok', 'v')).toMatch(/^[0-9a-f]{64}$/); expect(challengeFor('x', 'v')).not.toMatch(/^[0-9a-f]{64}$/);
      expect(authorizationUrl('x', app, 's', 'c')).toContain(encodeURIComponent('http://127.0.0.1:3090/api/publishing/oauth/x/callback'));
      expect(authorizationUrl('youtube', app, 's', 'c')).toContain(encodeURIComponent('http://localhost:3090/'));
      const s = server([[/fb_exchange_token/, () => json({ access_token: 'long' })], [/oauth\/access_token/, () => json({ access_token: 'short' })], [/me\/accounts.*access_token=long/, () => json({ data: [{ id: '1', name: 'Page', access_token: 'page' }] })]]);
      vi.stubGlobal('fetch', s.f); expect((await exchangeCode('facebook', app, 'code', 'v'))[0]).toMatchObject({ externalId: '1', tokens: { accessToken: 'page' } });
    } finally { vi.unstubAllGlobals(); delete process.env.RM_LOCAL; delete process.env.PORT; }
  });
});

describe('the calendar itself', () => {
  let db: DB; let close: () => Promise<void>; let actor: Actor; let video: string; let shortId: string; let sent = 0; let answer: () => Response;
  const soon = (h = 5) => new Date(Date.now() + h * 3_600_000).toISOString();
  const post = (more: object = {}) => ({ videoAssetId: video, title: 'כותרת', caption: 'טקסט', hashtags: ['סוכן'], scheduledAt: soon(), targets: [{ network: 'telegram', accountId: tg }], ...more });
  let tg: string; let xa: string; let practice: string;
  const due = async (id: string, minutesAgo = 1) => { const at = new Date(Date.now() - minutesAgo * 60_000); await db.update(jobs).set({ runAt: at }).where(eq(jobs.type, 'post.send')); await db.update(publications).set({ scheduledAt: at }).where(eq(publications.postId, id)); };
  const drain = () => new Worker(db, { concurrency: 1 }).drain();
  const one = async (id: string) => (await svc.listPosts(db, actor, { ids: [id] }))[0];
  const target = async (id: string) => (await one(id)).targets[0];
  beforeAll(async () => {
    ({ db, close } = await testDb()); actor = await testActor(db);
    const f = path.join(os.tmpdir(), `posts-${process.pid}.mp4`); await run(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=180x320:d=4', '-pix_fmt', 'yuv420p', f], { timeoutMs: 60_000 });
    video = (await createAssetFromFile(db, { orgId: actor.orgId, name: 'v.mp4', filePath: f, mimeType: 'video/mp4', kind: 'video', source: 'upload' })).id; fs.rmSync(f);
    const acc = async (platform: string, tokens: object | null, status = 'connected') => (await db.insert(socialAccounts).values({ orgId: actor.orgId, platform, displayName: platform, externalId: '1', status, encryptedTokens: tokens ? encryptSecret(JSON.stringify(tokens)) : null }).returning())[0].id;
    tg = await acc('telegram', { botToken: '1:a', channel: '@c' }); xa = await acc('x', { accessToken: 'a' }); practice = await acc('youtube', null, 'practice');
    const script = offlineScript('לקוח משאיר פרטים. אחרי שעה הוא אצל מתחרה. סוכן קולי חוזר תוך דקה.', 'he');
    [{ id: shortId }] = await db.insert(rmShorts).values({ orgId: actor.orgId, status: 'review', title: 't', inputKind: 'script', script: { ...script, post: { ...script.post, xThread: ['ציוץ ראשון'], linkedin: 'טקסט ללינקדאין' } }, videoAssetId: video }).returning();
    process.env.RM_EXPORT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'exp-'));
  });
  afterAll(async () => { fs.rmSync(process.env.RM_EXPORT_DIR!, { recursive: true, force: true }); delete process.env.RM_EXPORT_DIR; await close(); });
  beforeEach(() => { sent = 0; answer = () => json({ result: { message_id: 1, chat: { username: 'c', id: 1 } } }); vi.stubGlobal('fetch', (async () => { sent++; return answer(); }) as unknown as typeof fetch); });
  afterEach(() => vi.unstubAllGlobals());

  it('is off at first: the time comes, nothing leaves, and the post waits for the owner', async () => {
    expect((await getPublishSettings(db, actor.orgId)).live).toBe(false);
    const [p] = await svc.createPosts(db, actor, { posts: [post()], schedule: true }); expect(p.state).toBe('scheduled');
    await drain(); expect(sent).toBe(0); expect((await target(p.id)).status).toBe('scheduled');
    await due(p.id); await drain(); expect(sent).toBe(0); expect(await target(p.id)).toMatchObject({ status: 'missed', error: 'off' }); expect((await one(p.id)).state).toBe('waiting');
    expect((await svc.waitingPosts(db, actor)).map((q) => q.id)).toEqual([p.id]);
    await expect(svc.actOnPost(db, actor, p.id, 'late', {})).rejects.toThrow(/switched off/);
    await savePublishSettings(db, actor, { live: true }); await drain(); expect(sent).toBe(0); // turning it on does not empty the backlog
    await svc.actOnPost(db, actor, p.id, 'late', {}); await drain(); expect(sent).toBe(1); expect(await target(p.id)).toMatchObject({ status: 'published', url: 'https://t.me/c/1' });
  });
  it('sends on time, a little late by itself, and very late only on a press', async () => {
    const [a, b] = await svc.createPosts(db, actor, { posts: [post(), post()], schedule: true });
    await due(a.id, 40); await db.update(publications).set({ scheduledAt: new Date(Date.now() - 3 * 3_600_000) }).where(eq(publications.postId, b.id)); await drain();
    expect((await target(a.id)).status).toBe('published'); expect(await target(b.id)).toMatchObject({ status: 'missed', error: 'late' }); expect(sent).toBe(1);
  });
  it('never sends again when it cannot know, and tries again when it can', async () => {
    const [p] = await svc.createPosts(db, actor, { posts: [post()], schedule: true }); await due(p.id); answer = () => new Response('', { status: 502 }); await drain();
    expect(sent).toBe(1); expect((await target(p.id)).status).toBe('unsure');
    await svc.actOnPost(db, actor, p.id, 'posted', { targetId: (await target(p.id)).id, url: 'https://t.me/c/9' }); expect(await target(p.id)).toMatchObject({ status: 'published', url: 'https://t.me/c/9' });
    const [q] = await svc.createPosts(db, actor, { posts: [post()], schedule: true }); await due(q.id); await db.update(publications).set({ status: 'publishing' }).where(eq(publications.postId, q.id)); sent = 0; await drain();
    expect(sent).toBe(0); expect((await target(q.id)).status).toBe('unsure');
    const [r] = await svc.createPosts(db, actor, { posts: [post()], schedule: true }); await due(r.id); answer = () => new Response('slow down', { status: 429 }); await new Worker(db, { concurrency: 1 }).drain();
    expect((await target(r.id)).status).toBe('scheduled'); const [j] = await db.select().from(jobs).where(eq(jobs.status, 'queued')); expect(j.attempts).toBe(1); await svc.actOnPost(db, actor, r.id, 'cancel', {});
  });
  it('asks for the price of X, and again when it goes up', async () => {
    const paid = (caption: string) => post({ targets: [{ network: 'x', accountId: xa, caption }] });
    await expect(svc.createPosts(db, actor, { posts: [paid('בלי קישור')], schedule: true })).rejects.toThrow('cost:0.015');
    const [p] = await svc.createPosts(db, actor, { posts: [paid('בלי קישור')], schedule: true, approvedUsd: 0.015 });
    await expect(svc.updatePost(db, actor, p.id, { targets: [{ network: 'x', accountId: xa, caption: 'עם https://a.co' }] })).rejects.toThrow('cost:0.2');
    expect((await target(p.id)).status).toBe('scheduled');
    expect((await svc.updatePost(db, actor, p.id, { scheduledAt: soon(9) })).targets[0].status).toBe('scheduled'); // a new time costs nothing more
    await svc.actOnPost(db, actor, p.id, 'cancel', {}); expect((await one(p.id)).state).toBe('canceled');
    await db.update(jobs).set({ runAt: new Date(0) }).where(eq(jobs.type, 'post.send')); await drain(); expect(sent).toBe(0);
  });
  it('prepares a network without an account for posting by hand, and practice accounts send nothing', async () => {
    const [p] = await svc.createPosts(db, actor, { posts: [post({ targets: [{ network: 'whatsapp' }, { network: 'youtube', accountId: practice }] })], schedule: true });
    await due(p.id); await drain(); expect((await one(p.id)).targets.map((t) => t.status).sort()).toEqual(['practiced', 'ready']); expect(sent).toBe(0);
    const t = (await one(p.id)).targets.find((q) => q.network === 'whatsapp')!; expect((await svc.actOnPost(db, actor, p.id, 'posted', { targetId: t.id })).state).toBe('done');
  });
  it('schedules a studio video with its own texts, and that approves it', async () => {
    const [v] = await svc.studioVideos(db, actor); expect(v.texts.x.caption).toBe('ציוץ ראשון'); expect(v.texts.linkedin.caption).toBe('טקסט ללינקדאין');
    const [p] = await svc.createPosts(db, actor, { posts: [post({ videoAssetId: undefined, shortId, targets: [{ network: 'linkedin' }] })], schedule: true });
    expect(p.targets[0].caption).toBe('טקסט ללינקדאין'); expect((await db.select().from(rmShorts).where(eq(rmShorts.id, shortId)))[0].status).toBe('approved');
    expect((await svc.studioVideos(db, actor))[0].used).toBe(true);
  });
  it('refuses the past, a foreign account, the same network twice and another workspace', async () => {
    await expect(svc.createPosts(db, actor, { posts: [post({ scheduledAt: soon(-3) })], schedule: true })).rejects.toThrow(/passed/);
    await expect(svc.createPosts(db, actor, { posts: [post({ targets: [{ network: 'x', accountId: tg }] })] })).rejects.toThrow(/does not belong/);
    await expect(svc.createPosts(db, actor, { posts: [post({ targets: [{ network: 'telegram' }, { network: 'telegram' }] })] })).rejects.toThrow(/twice/);
    const other = await testActor(db); await expect(svc.createPosts(db, other, { posts: [post()] })).rejects.toThrow(/not found/i); expect(await svc.listPosts(db, other)).toEqual([]);
  });
  it('turns a phone video into one that every network accepts', async () => {
    const f = path.join(os.tmpdir(), `phone-${process.pid}.mov`); await run(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=180x320:d=3', '-c:v', 'mpeg4', f], { timeoutMs: 60_000 });
    const a = await createAssetFromFile(db, { orgId: actor.orgId, name: 'IMG 1.mov', filePath: f, mimeType: 'video/quicktime', kind: 'video', source: 'upload' }); fs.rmSync(f);
    const v = await svc.prepareVideo(db, actor, a.id); expect(v.facts).toMatchObject({ width: 180, height: 320 }); expect(v.thumbAssetId).toBeTruthy(); expect((await getAsset(db, actor.orgId, v.videoAssetId)).mimeType).toBe('video/mp4'); await expect(getAsset(db, actor.orgId, a.id)).rejects.toThrow();
  });
  it('keeps the app codes encrypted, shared by Instagram and Facebook', async () => {
    await saveOauthApp(db, actor, 'instagram', { clientId: 'abcd', clientSecret: 'secret-1' }); expect(await oauthApp(db, actor.orgId, 'facebook')).toEqual({ clientId: 'abcd', clientSecret: 'secret-1' });
    const { appSettings } = await import('../src/lib/db/schema'); expect(JSON.stringify(await db.select().from(appSettings))).not.toContain('secret-1');
    expect(JSON.stringify(await svc.networksView(db, actor))).not.toMatch(/secret-1|botToken/);
  });
  it('keeps the other settings when one is saved, and knows its days', async () => {
    const s = await savePublishSettings(db, actor, { networks: ['telegram'] }); expect(s.live).toBe(true); expect(s.hours[6]).toEqual(['20:30']); expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    await expect(savePublishSettings(db, actor, { hours: { ...s.hours, 0: ['25:00'] } })).rejects.toThrow();
  });
});
