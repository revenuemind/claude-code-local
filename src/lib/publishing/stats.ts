/**
 * How many people saw a post, as the network itself says it. Only what the official documentation offers to
 * the owner of the post (read on 27 December 2026). A number that a network does not give stays empty.
 */
import { httpJson } from '../providers/http';
import type { AdapterContext } from '../providers/types';
import type { NetworkId } from './networks';

export interface Numbers { views: number | null; likes: number | null; comments: number | null; shares: number | null }
export interface Out { id: string; url: string | null }
type Ctx = Pick<AdapterContext, 'signal'> & Partial<AdapterContext>;
type Read = (posts: Out[], tokens: Record<string, string>, ctx: Ctx) => Promise<Map<string, Numbers>>;
const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || 'v27.0'}`;
const int = (v: unknown): number | null => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null; };
const chunks = <T>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/** One post that was deleted at the network does not hide the numbers of the others. When all of them fail, the reason comes out. */
async function each(posts: Out[], one: (p: Out) => Promise<Numbers>): Promise<Map<string, Numbers>> {
  const out = new Map<string, Numbers>(); let error: unknown;
  for (const p of posts) try { out.set(p.id, await one(p)); } catch (e) { error = e; if ((e as { status?: number }).status === 401) throw e; }
  if (posts.length && !out.size) throw error;
  return out;
}

const youtube: Read = async (posts, t, ctx) => {
  const out = new Map<string, Numbers>();
  for (const part of chunks(posts, 50)) {
    const r = await httpJson<{ items?: Array<{ id: string; statistics?: Record<string, string> }> }>('youtube', `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${part.map((p) => encodeURIComponent(p.id)).join(',')}`, { ...ctx, credentials: {} }, { headers: { authorization: `Bearer ${t.accessToken}` } });
    for (const v of r.items ?? []) out.set(v.id, { views: int(v.statistics?.viewCount), likes: int(v.statistics?.likeCount), comments: int(v.statistics?.commentCount), shares: null });
  }
  return out;
};
type Insights = { data?: Array<{ name: string; values?: Array<{ value: unknown }>; total_value?: { value: unknown } }> };
const insight = (r: Insights, name: string) => { const x = r.data?.find((d) => d.name === name); return int(x?.total_value?.value ?? x?.values?.at(-1)?.value); };
const instagram: Read = (posts, t, ctx) => each(posts, async (p) => {
  const r = await httpJson<Insights>('instagram', `${GRAPH}/${encodeURIComponent(p.id)}/insights?metric=views,likes,comments,shares`, { ...ctx, credentials: {} }, { headers: { authorization: `Bearer ${t.accessToken}` } });
  return { views: insight(r, 'views'), likes: insight(r, 'likes'), comments: insight(r, 'comments'), shares: insight(r, 'shares') };
});
const facebook: Read = (posts, t, ctx) => each(posts, async (p) => {
  const metric = p.url?.includes('/reel/') ? 'fb_reels_total_plays' : 'total_video_views';
  const r = await httpJson<Insights>('facebook', `${GRAPH}/${encodeURIComponent(p.id)}/video_insights?metric=${metric}`, { ...ctx, credentials: {} }, { headers: { authorization: `Bearer ${t.accessToken}` } });
  return { views: insight(r, metric), likes: null, comments: null, shares: null };
});
const vimeo: Read = (posts, t, ctx) => each(posts, async (p) => {
  const r = await httpJson<{ stats?: { plays?: unknown } }>('vimeo', `https://api.vimeo.com${p.id.startsWith('/') ? p.id : `/videos/${p.id}`}?fields=stats.plays`, { ...ctx, credentials: {} }, { headers: { authorization: `Bearer ${t.accessToken}`, accept: 'application/vnd.vimeo.*+json;version=3.4' } });
  return { views: int(r.stats?.plays), likes: null, comments: null, shares: null };
});
/** Bluesky counts no views at all, only what people did. Its numbers are public, so no key is sent. */
const bluesky: Read = async (posts, _t, ctx) => {
  const out = new Map<string, Numbers>();
  for (const part of chunks(posts, 25)) {
    const r = await httpJson<{ posts?: Array<{ uri: string; likeCount?: number; replyCount?: number; repostCount?: number }> }>('bluesky', `https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?${part.map((p) => `uris=${encodeURIComponent(p.id)}`).join('&')}`, { ...ctx, credentials: {} });
    for (const p of r.posts ?? []) out.set(p.uri, { views: null, likes: int(p.likeCount), comments: int(p.replyCount), shares: int(p.repostCount) });
  }
  return out;
};
/** Costs money for every post that is read, so it runs only on the owner's press. */
const x: Read = async (posts, t, ctx) => {
  const out = new Map<string, Numbers>();
  for (const part of chunks(posts, 100)) {
    const r = await httpJson<{ data?: Array<{ id: string; public_metrics?: Record<string, number> }> }>('x', `https://api.x.com/2/tweets?ids=${part.map((p) => p.id).join(',')}&tweet.fields=public_metrics`, { ...ctx, credentials: {} }, { headers: { authorization: `Bearer ${t.accessToken}` } });
    for (const p of r.data ?? []) out.set(p.id, { views: int(p.public_metrics?.impression_count), likes: int(p.public_metrics?.like_count), comments: int(p.public_metrics?.reply_count), shares: int(p.public_metrics?.retweet_count) });
  }
  return out;
};
export const READERS: Partial<Record<NetworkId, Read>> = { youtube, instagram, facebook, vimeo, bluesky, x };
