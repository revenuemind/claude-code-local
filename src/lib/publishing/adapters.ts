/**
 * Posting to each network through its official interface. The calls follow the documentation as it
 * read on 26 December 2026 and are tested against simulated servers; none has met a live account yet.
 *
 * A post must never go out twice. Everything before the call that makes the post visible may be
 * repeated. That last call goes through `final`: when its answer is lost, the post is marked
 * "not sure" and waits for a person, instead of being sent again.
 */
import fs from 'node:fs';
import { http, httpJson, type HttpOptions } from '../providers/http';
import { ProviderError, type AdapterContext } from '../providers/types';
import type { PublishPlatform } from './captions';
import { fullText, network, withTags, type NetworkId } from './networks';

export interface PublishInput {
  videoPath: string;
  /** Short-lived public URL of the video (required by Blotato). */
  videoUrl?: string | null;
  thumbnailPath?: string | null;
  title: string;
  caption: string;
  hashtags: string[];
  /** The posts after the first one, where the network has threads. */
  thread?: string[];
  privacy: 'public' | 'private' | 'unlisted';
  scheduledAt?: Date | null;
  account: { externalId: string | null; tokens: Record<string, string> };
  video?: { seconds: number | null; width: number | null; height: number | null };
  /** The video shows a realistic person or scene that was made with AI. */
  ai?: boolean;
  language?: string;
}
export interface PublishResult { status: 'published' | 'processing' | 'scheduled' | 'manual'; externalPostId?: string; externalUrl?: string; note?: string }
export interface PublishAdapter { publish(input: PublishInput, ctx: Omit<AdapterContext, 'credentials'>): Promise<PublishResult> }

/** The network may or may not have the post. Never sent again by itself. */
export class UnsureError extends Error { retryable = false; constructor(m: string) { super(m); this.name = 'UnsureError'; } }
async function final<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    if (e instanceof ProviderError && (e.status === null || e.status >= 500)) throw new UnsureError(e.message);
    throw e;
  }
}

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v27.0';
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
const bytes = (p: string) => new Uint8Array(fs.readFileSync(p));
const UPLOAD = 30 * 60_000;
const refuse = (id: string, m: string) => new ProviderError(`${id}: ${m}`, 200, false, id);

function token(input: PublishInput, platform: string): string {
  const t = input.account.tokens.accessToken;
  if (!t) throw new ProviderError(`${platform}: account is not connected (no access token)`, 401, false, platform);
  return t;
}
/** Asks again and again until the network has finished with the file. */
async function until<T>(ctx: Omit<AdapterContext, 'credentials'>, tries: number, everyMs: number, ask: () => Promise<T | null>): Promise<T | null> {
  for (let i = 0; i < tries; i++) {
    const r = await ask(); if (r !== null) return r;
    if (ctx.signal?.aborted) throw new Error('canceled');
    await new Promise((x) => setTimeout(x, Number(process.env.PUBLISH_POLL_MS ?? everyMs)));
  }
  return null;
}
const form = (o: Record<string, string | Blob>, file?: string) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) { if (typeof v === 'string') f.append(k, v); else f.append(k, v, file ?? 'video.mp4'); } return f; };
/** Multipart bodies set their own content type, so they skip the JSON helper. */
async function send<T>(id: string, url: string, ctx: Omit<AdapterContext, 'credentials'>, o: { headers?: Record<string, string>; body: FormData | URLSearchParams; timeoutMs?: number }): Promise<T> {
  let res: Response;
  try { res = await (ctx.fetch ?? fetch)(url, { method: 'POST', headers: o.headers, body: o.body, signal: AbortSignal.any([AbortSignal.timeout(o.timeoutMs ?? UPLOAD), ...(ctx.signal ? [ctx.signal] : [])]) }); } catch (e) { throw new ProviderError(`${id} network error: ${(e as Error).message}`, null, true, id); }
  const text = await res.text();
  if (!res.ok) throw new ProviderError(`${id} HTTP ${res.status}: ${text.slice(0, 300)}`, res.status, res.status >= 500 || res.status === 429, id);
  try { return (text ? JSON.parse(text) : {}) as T; } catch { return {} as T; }
}

// ───────────────────────── YouTube (Data API v3, resumable upload) ─────────────────────────
export const youtube: PublishAdapter = {
  async publish(input, ctx) {
    const at = token(input, 'youtube'); const c = { ...ctx, credentials: {} };
    const size = fs.statSync(input.videoPath).size;
    const plain = (s: string) => s.replace(/[<>]/g, '');
    const status: Record<string, unknown> = { privacyStatus: input.scheduledAt ? 'private' : input.privacy, selfDeclaredMadeForKids: false, ...(input.ai ? { containsSyntheticMedia: true } : {}) };
    if (input.scheduledAt) status.publishAt = input.scheduledAt.toISOString();
    const tags: string[] = []; let used = 0;
    for (const h of input.hashtags.map((x) => x.replace(/^#/, ''))) { used += h.length + 3; if (used > 480) break; tags.push(h); }
    const init = await http('youtube', 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', c, {
      headers: { authorization: `Bearer ${at}`, 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(size) },
      body: { snippet: { title: plain(input.title).slice(0, 100), description: plain(withTags(input.caption, input.hashtags.slice(0, 5))).slice(0, 5000), tags, categoryId: '22' }, status },
    });
    const uploadUrl = init.headers.get('location');
    if (!uploadUrl) throw new ProviderError('youtube: no resumable upload URL returned', 200, true, 'youtube');
    const video = await final(() => httpJson<{ id?: string }>('youtube', uploadUrl, c, { method: 'PUT', headers: { authorization: `Bearer ${at}`, 'content-type': 'video/mp4' }, body: bytes(input.videoPath), timeoutMs: 60 * 60_000 }));
    if (!video.id) throw new UnsureError('youtube: upload finished without a video id');
    const short = !!input.video?.height && !!input.video.width && input.video.height > input.video.width;
    if (input.thumbnailPath && !short) {
      await http('youtube', `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${video.id}`, c, { method: 'POST', headers: { authorization: `Bearer ${at}`, 'content-type': 'image/jpeg' }, body: bytes(input.thumbnailPath) }).catch(() => null); // needs a verified channel; not worth failing for
    }
    return { status: input.scheduledAt ? 'scheduled' : 'published', externalPostId: video.id, externalUrl: short ? `https://www.youtube.com/shorts/${video.id}` : `https://www.youtube.com/watch?v=${video.id}` };
  },
};

// ───────────────────────── TikTok (Content Posting API, direct post) ─────────────────────────
type TikTokError = { error?: { code: string; message: string } };
export const tiktok: PublishAdapter = {
  async publish(input, ctx) {
    const at = token(input, 'tiktok'); const c = { ...ctx, credentials: {} };
    const headers = { authorization: `Bearer ${at}`, 'content-type': 'application/json; charset=UTF-8' };
    const call = async <T>(p: string, body: unknown) => { const r = await httpJson<T & TikTokError>('tiktok', `https://open.tiktokapis.com/v2/post/publish/${p}`, c, { headers, body }); if (r.error && r.error.code !== 'ok') throw refuse('tiktok', r.error.message); return r; };
    // TikTok wants the allowed privacy levels asked before every post.
    const who = await call<{ data?: { privacy_level_options?: string[]; max_video_post_duration_sec?: number; comment_disabled?: boolean } }>('creator_info/query/', {});
    const open = who.data?.privacy_level_options ?? [];
    const pub = input.account.tokens.audited === 'true' && input.privacy === 'public' && open.includes('PUBLIC_TO_EVERYONE');
    const max = who.data?.max_video_post_duration_sec;
    if (max && input.video?.seconds && input.video.seconds > max) throw refuse('tiktok', `this account can post up to ${max} seconds`);
    const size = fs.statSync(input.videoPath).size;
    const chunk = Math.min(size, 10 * 1024 * 1024);
    const chunks = Math.max(1, Math.floor(size / chunk));
    const init = await call<{ data?: { publish_id?: string; upload_url?: string } }>('video/init/', {
      post_info: { title: fullText('tiktok', input), privacy_level: pub ? 'PUBLIC_TO_EVERYONE' : 'SELF_ONLY', disable_duet: false, disable_comment: !!who.data?.comment_disabled, disable_stitch: false, brand_content_toggle: false, brand_organic_toggle: false, ...(input.ai ? { is_aigc: true } : {}) },
      source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunk, total_chunk_count: chunks },
    });
    const { publish_id, upload_url } = init.data ?? {};
    if (!publish_id || !upload_url) throw new ProviderError('tiktok: init returned no upload URL', 200, true, 'tiktok');
    const buf = fs.readFileSync(input.videoPath);
    for (let i = 0; i < chunks; i++) {
      const start = i * chunk; const end = i === chunks - 1 ? size - 1 : start + chunk - 1;
      const put = () => http('tiktok', upload_url, c, { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-range': `bytes ${start}-${end}/${size}` }, body: new Uint8Array(buf.subarray(start, end + 1)), timeoutMs: UPLOAD });
      await (i === chunks - 1 ? final(put) : put());
    }
    const done = await until(ctx, 24, 5000, async () => { const s = await call<{ data?: { status?: string; fail_reason?: string } }>('status/fetch/', { publish_id }).catch(() => null); const st = s?.data?.status; if (st === 'FAILED') throw refuse('tiktok', s?.data?.fail_reason ?? 'failed'); return st === 'PUBLISH_COMPLETE' ? st : null; });
    return { status: done ? 'published' : 'processing', externalPostId: publish_id, note: pub ? undefined : 'Posted as private (SELF_ONLY): unaudited TikTok apps cannot post publicly.' };
  },
};

// ───────────────────────── Instagram Reels (Facebook Login, resumable upload) ─────────────────────────
export const instagram: PublishAdapter = {
  async publish(input, ctx) {
    const at = token(input, 'instagram'); const ig = input.account.externalId; const c = { ...ctx, credentials: {} };
    if (!ig) throw new ProviderError('instagram: missing Instagram business account id', 400, false, 'instagram');
    const r = await httpJson<{ id: string; uri?: string }>('instagram', `${GRAPH}/${ig}/media`, c, { body: { media_type: 'REELS', upload_type: 'resumable', caption: fullText('instagram', input), ...(input.ai ? { is_ai_generated: true } : {}), access_token: at } });
    const size = fs.statSync(input.videoPath).size;
    await http('instagram', r.uri ?? `https://rupload.facebook.com/ig-api-upload/${GRAPH_VERSION}/${r.id}`, c, { method: 'POST', headers: { authorization: `OAuth ${at}`, offset: '0', file_size: String(size) }, body: bytes(input.videoPath), timeoutMs: UPLOAD });
    const ready = await until(ctx, 60, 5000, async () => {
      const s = await httpJson<{ status_code?: string }>('instagram', `${GRAPH}/${r.id}?fields=status_code`, c, { headers: { authorization: `Bearer ${at}` } });
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw refuse('instagram', `the video was not accepted (${s.status_code})`);
      return s.status_code === 'FINISHED' ? true : null;
    });
    if (!ready) throw new ProviderError('instagram: the video is still being processed', null, true, 'instagram');
    const pub = await final(() => httpJson<{ id: string }>('instagram', `${GRAPH}/${ig}/media_publish`, c, { body: { creation_id: r.id, access_token: at } }));
    const link = await httpJson<{ permalink?: string }>('instagram', `${GRAPH}/${pub.id}?fields=permalink`, c, { headers: { authorization: `Bearer ${at}` } }).catch(() => null);
    return { status: 'published', externalPostId: pub.id, externalUrl: link?.permalink };
  },
};

// ───────────────────────── Facebook Page: a reel up to 90 seconds, a video above that ─────────────────────────
export const facebook: PublishAdapter = {
  async publish(input, ctx) {
    const at = token(input, 'facebook'); const page = input.account.externalId; const c = { ...ctx, credentials: {} };
    if (!page) throw new ProviderError('facebook: missing Page id', 400, false, 'facebook');
    const text = fullText('facebook', input);
    const v = input.video; const reel = !!v?.seconds && v.seconds >= 3 && v.seconds <= 90 && !!v.height && !!v.width && v.height > v.width;
    if (!reel) {
      const body = form({ access_token: at, title: input.title.slice(0, 255), description: text, ...(input.scheduledAt ? { published: 'false', scheduled_publish_time: String(Math.floor(input.scheduledAt.getTime() / 1000)) } : {}), source: new Blob([bytes(input.videoPath)], { type: 'video/mp4' }) });
      const j = await final(() => send<{ id?: string }>('facebook', `https://graph-video.facebook.com/${GRAPH_VERSION}/${page}/videos`, ctx, { body }));
      return { status: input.scheduledAt ? 'scheduled' : 'published', externalPostId: j.id, externalUrl: j.id ? `https://www.facebook.com/${page}/videos/${j.id}` : undefined };
    }
    const start = await httpJson<{ video_id: string; upload_url: string }>('facebook', `${GRAPH}/${page}/video_reels`, c, { body: { upload_phase: 'start', access_token: at } });
    await http('facebook', start.upload_url, c, { method: 'POST', headers: { authorization: `OAuth ${at}`, offset: '0', file_size: String(fs.statSync(input.videoPath).size) }, body: bytes(input.videoPath), timeoutMs: UPLOAD });
    await final(() => httpJson('facebook', `${GRAPH}/${page}/video_reels`, c, { body: { upload_phase: 'finish', video_id: start.video_id, video_state: input.scheduledAt ? 'SCHEDULED' : 'PUBLISHED', ...(input.scheduledAt ? { scheduled_publish_time: Math.floor(input.scheduledAt.getTime() / 1000) } : {}), title: input.title.slice(0, 255), description: text, ...(input.ai ? { is_ai_generated: true } : {}), access_token: at } }));
    return { status: input.scheduledAt ? 'scheduled' : 'published', externalPostId: start.video_id, externalUrl: `https://www.facebook.com/reel/${start.video_id}` };
  },
};

// ───────────────────────── LinkedIn (personal profile) ─────────────────────────
const LI = 'https://api.linkedin.com';
export const linkedin: PublishAdapter = {
  async publish(input, ctx) {
    const at = token(input, 'linkedin'); const c = { ...ctx, credentials: {} };
    const author = `urn:li:person:${input.account.externalId}`; const text = fullText('linkedin', input);
    const h = { authorization: `Bearer ${at}`, 'Linkedin-Version': process.env.LINKEDIN_VERSION || '202611', 'X-Restli-Protocol-Version': '2.0.0' };
    const link = (urn: string | null): PublishResult => ({ status: 'published', externalPostId: urn ?? undefined, externalUrl: urn ? `https://www.linkedin.com/feed/update/${urn}/` : undefined });
    const size = fs.statSync(input.videoPath).size; const file = fs.readFileSync(input.videoPath);
    let init: { value: { video: string; uploadToken: string; uploadInstructions: Array<{ uploadUrl: string; firstByte: number; lastByte: number }> } };
    try {
      init = await httpJson('linkedin', `${LI}/rest/videos?action=initializeUpload`, c, { headers: h, body: { initializeUploadRequest: { owner: author, fileSizeBytes: size, uploadCaptions: false, uploadThumbnail: false } } });
    } catch (e) {
      if (!(e instanceof ProviderError) || ![403, 404, 426].includes(e.status ?? 0)) throw e;
      // Self-serve apps are documented only for this older set of calls.
      const old = { authorization: `Bearer ${at}`, 'X-Restli-Protocol-Version': '2.0.0' };
      const reg = await httpJson<{ value: { asset: string; uploadMechanism: Record<string, { uploadUrl: string }> } }>('linkedin', `${LI}/v2/assets?action=registerUpload`, c, { headers: old, body: { registerUploadRequest: { recipes: ['urn:li:digitalmediaRecipe:feedshare-video'], owner: author, serviceRelationships: [{ relationshipType: 'OWNER', identifier: 'urn:li:userGeneratedContent' }] } } });
      await http('linkedin', Object.values(reg.value.uploadMechanism)[0].uploadUrl, c, { method: 'PUT', headers: { authorization: `Bearer ${at}`, 'content-type': 'application/octet-stream' }, body: new Uint8Array(file), timeoutMs: UPLOAD });
      const res = await final(() => http('linkedin', `${LI}/v2/ugcPosts`, c, { headers: old, body: { author, lifecycleState: 'PUBLISHED', specificContent: { 'com.linkedin.ugc.ShareContent': { shareCommentary: { text }, shareMediaCategory: 'VIDEO', media: [{ status: 'READY', media: reg.value.asset, title: { text: input.title.slice(0, 200) } }] } }, visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' } } }));
      return link(res.headers.get('x-restli-id'));
    }
    const etags: string[] = [];
    for (const p of init.value.uploadInstructions) {
      const r = await http('linkedin', p.uploadUrl, c, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array(file.subarray(p.firstByte, p.lastByte + 1)), timeoutMs: UPLOAD });
      etags.push((r.headers.get('etag') ?? '').replace(/^"|"$/g, ''));
    }
    const { video, uploadToken } = init.value;
    await http('linkedin', `${LI}/rest/videos?action=finalizeUpload`, c, { headers: h, body: { finalizeUploadRequest: { video, uploadToken: uploadToken ?? '', uploadedPartIds: etags } } });
    const ready = await until(ctx, 90, 4000, async () => { const s = await httpJson<{ status?: string }>('linkedin', `${LI}/rest/videos/${encodeURIComponent(video)}`, c, { headers: h }); if (s.status === 'PROCESSING_FAILED') throw refuse('linkedin', 'the video was not accepted'); return s.status === 'AVAILABLE' ? true : null; });
    if (!ready) throw new ProviderError('linkedin: the video is still being processed', null, true, 'linkedin');
    const commentary = text.replace(/[|{}@[\]()<>\\*_~]/g, '\\$&').replace(/#(?![\p{L}\p{N}])/gu, '\\#');
    const post = await final(() => http('linkedin', `${LI}/rest/posts`, c, { headers: h, body: { author, commentary, visibility: 'PUBLIC', distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] }, content: { media: { title: input.title.slice(0, 200), id: video } }, lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false } }));
    return link(post.headers.get('x-restli-id'));
  },
};

// ───────────────────────── X (paid per post) ─────────────────────────
export const x: PublishAdapter = {
  async publish(input, ctx) {
    const at = token(input, 'x'); const c = { ...ctx, credentials: {} }; const headers = { authorization: `Bearer ${at}` }; const X = 'https://api.x.com/2';
    const file = fs.readFileSync(input.videoPath);
    const init = await httpJson<{ data: { id: string } }>('x', `${X}/media/upload/initialize`, c, { headers, body: { media_type: 'video/mp4', total_bytes: file.length, media_category: 'tweet_video' } });
    const id = init.data.id; const part = 4 * 1024 * 1024;
    for (let i = 0; i * part < file.length; i++) await send('x', `${X}/media/upload/${id}/append`, ctx, { headers, body: form({ segment_index: String(i), media: new Blob([new Uint8Array(file.subarray(i * part, (i + 1) * part))]) }) });
    type Info = { data?: { processing_info?: { state: string; error?: { message?: string } } } };
    let info = await httpJson<Info>('x', `${X}/media/upload/${id}/finalize`, c, { method: 'POST', headers });
    const ready = await until(ctx, 90, 4000, async () => {
      const p = info.data?.processing_info; if (!p || p.state === 'succeeded') return true;
      if (p.state === 'failed') throw refuse('x', p.error?.message ?? 'the video was not accepted');
      info = await httpJson<Info>('x', `${X}/media/upload?command=STATUS&media_id=${id}`, c, { headers }); return null;
    });
    if (!ready) throw new ProviderError('x: the video is still being processed', null, true, 'x');
    const post = await final(() => httpJson<{ data: { id: string } }>('x', `${X}/tweets`, c, { headers, body: { text: fullText('x', input), media: { media_ids: [id] }, ...(input.ai ? { made_with_ai: true } : {}) } }));
    // The first post is out. Whatever happens from here on, it is never sent again: a thread that stops in the middle is said, not repeated.
    let last = post.data.id; let cut = false;
    for (const text of input.thread ?? []) {
      try { last = (await httpJson<{ data: { id: string } }>('x', `${X}/tweets`, c, { headers, body: { text, reply: { in_reply_to_tweet_id: last } } })).data.id; } catch { cut = true; break; }
    }
    return { status: 'published', externalPostId: post.data.id, externalUrl: `https://x.com/i/web/status/${post.data.id}`, note: cut ? 'THREAD_CUT' : undefined };
  },
};

// ───────────────────────── Telegram channel ─────────────────────────
export const telegram: PublishAdapter = {
  async publish(input, ctx) {
    const { botToken, channel } = input.account.tokens; const v = input.video;
    const body = form({ chat_id: channel, caption: fullText('telegram', input), supports_streaming: 'true', ...(v?.width && v.height ? { width: String(v.width), height: String(v.height) } : {}), ...(v?.seconds ? { duration: String(Math.round(v.seconds)) } : {}), video: new Blob([bytes(input.videoPath)], { type: 'video/mp4' }) });
    const r = await final(() => send<{ result: { message_id: number; chat: { username?: string; id: number } } }>('telegram', `https://api.telegram.org/bot${botToken}/sendVideo`, ctx, { body })).catch((e: Error) => { e.message = e.message.replaceAll(botToken, '…'); throw e; });
    const { chat, message_id } = r.result;
    return { status: 'published', externalPostId: String(message_id), externalUrl: chat.username ? `https://t.me/${chat.username}/${message_id}` : `https://t.me/c/${String(chat.id).replace(/^-100/, '')}/${message_id}` };
  },
};

// ───────────────────────── Bluesky ─────────────────────────
export async function blueskySession(tokens: Record<string, string>, ctx: Omit<AdapterContext, 'credentials'>) {
  const s = await httpJson<{ did: string; handle: string; accessJwt: string; didDoc?: { service?: Array<{ id: string; serviceEndpoint: string }> } }>('bluesky', 'https://bsky.social/xrpc/com.atproto.server.createSession', { ...ctx, credentials: {} }, { body: { identifier: tokens.handle.replace(/^@/, ''), password: tokens.appPassword } });
  const pds = s.didDoc?.service?.find((q) => q.id.endsWith('#atproto_pds'))?.serviceEndpoint ?? 'https://bsky.social';
  return { ...s, pds: pds.replace(/\/$/, '') };
}
export const tagFacets = (text: string) => [...text.matchAll(/#[\p{L}\p{N}_]+/gu)].map((m) => { const byteStart = Buffer.byteLength(text.slice(0, m.index)); return { index: { byteStart, byteEnd: byteStart + Buffer.byteLength(m[0]) }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag: m[0].slice(1) }] }; });
export const bluesky: PublishAdapter = {
  async publish(input, ctx) {
    const c = { ...ctx, credentials: {} }; const s = await blueskySession(input.account.tokens, ctx); const me = { authorization: `Bearer ${s.accessJwt}` };
    const { token: pass } = await httpJson<{ token: string }>('bluesky', `${s.pds}/xrpc/com.atproto.server.getServiceAuth?${new URLSearchParams({ aud: `did:web:${new URL(s.pds).host}`, lxm: 'com.atproto.repo.uploadBlob', exp: String(Math.floor(Date.now() / 1000) + 1800) })}`, c, { headers: me });
    type Job = { jobId: string; state?: string; blob?: unknown; error?: string; message?: string }; type Reply = Job & { jobStatus?: Job };
    const up = await httpJson<Reply>('bluesky', `https://video.bsky.app/xrpc/app.bsky.video.uploadVideo?${new URLSearchParams({ did: s.did, name: `${crypto.randomUUID().slice(0, 12)}.mp4` })}`, c, { method: 'POST', headers: { authorization: `Bearer ${pass}`, 'content-type': 'video/mp4' }, body: bytes(input.videoPath), timeoutMs: UPLOAD });
    let job: Job = up.jobStatus ?? up;
    const blob = await until(ctx, 180, 2000, async () => {
      if (job.blob) return job.blob;
      if (job.state === 'JOB_STATE_FAILED') throw refuse('bluesky', job.message ?? job.error ?? 'the video was not accepted');
      const r = await httpJson<Reply>('bluesky', `https://video.bsky.app/xrpc/app.bsky.video.getJobStatus?jobId=${encodeURIComponent(job.jobId)}`, c); job = r.jobStatus ?? r; return job.blob ?? null;
    });
    if (!blob) throw new ProviderError('bluesky: the video is still being processed', null, true, 'bluesky');
    const text = fullText('bluesky', input); const v = input.video;
    const rec = await final(() => httpJson<{ uri: string }>('bluesky', `${s.pds}/xrpc/com.atproto.repo.createRecord`, c, { headers: me, body: { repo: s.did, collection: 'app.bsky.feed.post', record: { $type: 'app.bsky.feed.post', text, createdAt: new Date().toISOString(), langs: [input.language ?? 'he'], facets: tagFacets(text), embed: { $type: 'app.bsky.embed.video', video: blob, alt: input.title.slice(0, 300), ...(v?.width && v.height ? { aspectRatio: { width: v.width, height: v.height } } : {}) } } } }));
    return { status: 'published', externalPostId: rec.uri, externalUrl: `https://bsky.app/profile/${s.did}/post/${rec.uri.split('/').pop()}` };
  },
};

// ───────────────────────── Vimeo (tus upload) ─────────────────────────
export const vimeo: PublishAdapter = {
  async publish(input, ctx) {
    const at = token(input, 'vimeo'); const c = { ...ctx, credentials: {} }; const accept = 'application/vnd.vimeo.*+json;version=3.4'; const file = fs.readFileSync(input.videoPath);
    // The video exists on Vimeo from this call on, so a lost answer here is already "not sure".
    const made = await final(() => httpJson<{ uri: string; link: string; upload: { upload_link: string } }>('vimeo', 'https://api.vimeo.com/me/videos?fields=uri,name,link,upload', c, { headers: { authorization: `Bearer ${at}`, accept }, body: { upload: { approach: 'tus', size: file.length }, name: input.title.slice(0, 128), description: withTags(input.caption, input.hashtags).slice(0, 5000), privacy: { view: 'anybody', embed: 'private' } } }));
    let at0 = 0;
    for (let i = 0; i < 5 && at0 < file.length; i++) {
      try { const r = await http('vimeo', made.upload.upload_link, c, { method: 'PATCH', headers: { 'Tus-Resumable': '1.0.0', 'Upload-Offset': String(at0), 'content-type': 'application/offset+octet-stream' }, body: new Uint8Array(file.subarray(at0)), timeoutMs: UPLOAD }); at0 = Number(r.headers.get('upload-offset') ?? file.length); } catch (e) {
        if (!(e as ProviderError).retryable) throw e;
        const r = await http('vimeo', made.upload.upload_link, c, { method: 'HEAD', headers: { 'Tus-Resumable': '1.0.0' } }).catch(() => null); if (r) at0 = Number(r.headers.get('upload-offset') ?? 0);
      }
    }
    if (at0 < file.length) throw new UnsureError('vimeo: the upload stopped in the middle');
    return { status: 'processing', externalPostId: made.uri, externalUrl: made.link };
  },
};

// ───────────────────────── Dailymotion (API v2, private key) ─────────────────────────
export async function dailymotionToken(tokens: Record<string, string>, ctx: Omit<AdapterContext, 'credentials'>) {
  return (await send<{ access_token: string }>('dailymotion', 'https://oauth2.dailymotion.com/v2/token', ctx, { body: new URLSearchParams({ grant_type: 'client_credentials', client_id: tokens.clientId, client_secret: tokens.clientSecret, scope: 'video.manage video.read account.read' }) })).access_token;
}
export const dailymotion: PublishAdapter = {
  async publish(input, ctx) {
    const c = { ...ctx, credentials: {} }; const headers = { authorization: `Bearer ${await dailymotionToken(input.account.tokens, ctx)}` }; const D = 'https://api.dailymotion.com/v2';
    const s = await httpJson<{ upload_url: string }>('dailymotion', `${D}/files/upload_sessions`, c, { method: 'POST', headers });
    const f = await send<{ url: string }>('dailymotion', s.upload_url, ctx, { body: form({ file: new Blob([bytes(input.videoPath)], { type: 'video/mp4' }) }) });
    const v = await final(() => httpJson<{ video_id: string }>('dailymotion', `${D}/profiles/${input.account.externalId}/videos`, c, { headers, body: { title: input.title.slice(0, 255), description: input.caption.slice(0, 3000), visibility: 'public', is_for_kids: false, source: { file_url: f.url }, tags: input.hashtags.map((h) => h.replace(/^#/, '')).slice(0, 10), language: input.language ?? 'he', is_ai_altered: !!input.ai } }));
    return { status: 'processing', externalPostId: v.video_id, externalUrl: `https://www.dailymotion.com/video/${v.video_id}` };
  },
};

// ───────────────────────── Blotato (optional third-party publisher) ─────────────────────────
export const blotato: PublishAdapter = {
  async publish(input, ctx) {
    const key = input.account.tokens.apiKey;
    if (!key) throw new ProviderError('blotato: missing API key', 401, false, 'blotato');
    if (!input.videoUrl) throw new ProviderError('blotato: requires APP_PUBLIC_URL so Blotato can fetch the video', 400, false, 'blotato');
    const c = { ...ctx, credentials: {} }; const o = (body: unknown): HttpOptions => ({ headers: { 'blotato-api-key': key }, body });
    const media = await httpJson<{ url: string }>('blotato', 'https://backend.blotato.com/v2/media', c, o({ url: input.videoUrl }));
    const target = input.account.tokens.targetPlatform || 'tiktok';
    const body: Record<string, unknown> = { post: { accountId: input.account.externalId, content: { text: withTags(input.caption, input.hashtags), mediaUrls: [media.url], platform: target }, target: { targetType: target } } };
    if (input.scheduledAt) body.scheduledTime = input.scheduledAt.toISOString();
    const r = await final(() => httpJson<{ postSubmissionId: string }>('blotato', 'https://backend.blotato.com/v2/posts', c, o(body)));
    return { status: input.scheduledAt ? 'scheduled' : 'processing', externalPostId: r.postSubmissionId };
  },
};

// ───────────────────────── Manual (download & post yourself) ─────────────────────────
export const manual: PublishAdapter = { async publish() { return { status: 'manual', note: 'Download the video and caption and post them yourself.' }; } };

export const PUBLISHERS: Partial<Record<PublishPlatform | NetworkId, PublishAdapter>> = { youtube, tiktok, instagram, facebook, linkedin, x, telegram, bluesky, vimeo, dailymotion, blotato, manual };
