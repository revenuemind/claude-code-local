/** What the numbers say. Pure, so it can be checked without a network or a database. */
import { isNetwork, network } from '../publishing/networks';
import type { Numbers } from '../publishing/stats';
import { addDays, dayOf, timeOf } from './calendar';

export interface Pub { id: string; postId: string; network: string; account: boolean; at: string; url: string | null; title: string; thumb: string | null; opening: number; shortId: string | null }
export interface Stat extends Numbers { publicationId: string; day: string; source: string }
export interface NetNumbers extends Numbers { id: string; network: string; url: string | null; day: string | null; source: string | null; how: 'network' | 'paid' | 'likes' | 'hand' }
export interface Group { n: number; times: number } // how much better or worse than the usual post on the same network
export const DAY = 86_400_000;
/** So little is known before this many videos that any "best" would be a coin toss. */
export const ENOUGH = { hours: 6, hour: 2, opening: 5 } as const;

export const howOf = (p: Pick<Pub, 'network' | 'account'>): NetNumbers['how'] => (p.account && isNetwork(p.network) ? network(p.network).views ?? 'hand' : 'hand');

/** Everything the screen shows, from the rows alone. */
export function summarize(pubs: Pub[], stats: Stat[], o: { now: number; tz: string }) {
  const today = dayOf(o.now, o.tz); const weekAgo = addDays(today, -7);
  const by = new Map<string, Stat[]>(); for (const s of [...stats].sort((a, b) => a.day.localeCompare(b.day))) by.set(s.publicationId, [...(by.get(s.publicationId) ?? []), s]);
  const last = (id: string) => by.get(id)?.at(-1) ?? null;
  /** What was added in the last seven days. Null when nobody looked a week ago, because then it is not known. */
  const gain = (p: Pub): number | null => {
    const v = last(p.id)?.views; if (v == null) return null;
    if (dayOf(p.at, o.tz) > weekAgo) return v;
    const old = by.get(p.id)!.filter((s) => s.day <= weekAgo && s.views != null).at(-1)?.views; return old == null ? null : Math.max(0, v - old);
  };
  const sum = (a: Array<number | null>) => { const k = a.filter((x): x is number => x != null); return k.length ? k.reduce((x, y) => x + y, 0) : null; };

  const videos = [...new Set(pubs.map((p) => p.postId))].map((id) => {
    const own = pubs.filter((p) => p.postId === id); const p = own[0];
    const nets: NetNumbers[] = own.map((x) => { const s = last(x.id); return { id: x.id, network: x.network, url: x.url, how: howOf(x), day: s?.day ?? null, source: s?.source ?? null, views: s?.views ?? null, likes: s?.likes ?? null, comments: s?.comments ?? null, shares: s?.shares ?? null }; });
    return { id, shortId: p.shortId, title: p.title, thumb: p.thumb, opening: p.opening, at: own.map((x) => x.at).sort()[0], views: sum(nets.map((n) => n.views)), week: sum(own.map(gain)), nets: nets.sort((a, b) => (b.views ?? -1) - (a.views ?? -1)) };
  }).sort((a, b) => b.at.localeCompare(a.at));
  const networks = [...new Set(pubs.map((p) => p.network))].map((n) => { const own = pubs.filter((p) => p.network === n); return { network: n, posts: own.length, counted: own.filter((p) => last(p.id)?.views != null).length, views: sum(own.map((p) => last(p.id)?.views ?? null)), likes: sum(own.map((p) => last(p.id)?.likes ?? null)) }; }).sort((a, b) => (b.views ?? -1) - (a.views ?? -1));

  // To compare hours and openings fairly, every post is measured against the usual post of its own network, and only after two days.
  const old = pubs.flatMap((p) => { const v = last(p.id)?.views; return v == null || o.now - Date.parse(p.at) < 2 * DAY ? [] : [{ p, v }]; });
  const usual = new Map(networks.map((n) => { const a = old.filter((x) => x.p.network === n.network); return [n.network, a.length ? a.reduce((s, x) => s + x.v, 0) / a.length : 0]; }));
  const perVideo = [...new Set(old.map((x) => x.p.postId))].flatMap((id) => { const a = old.filter((x) => x.p.postId === id && usual.get(x.p.network)! > 0); return a.length ? [{ p: a[0].p, r: a.reduce((s, x) => s + x.v / usual.get(x.p.network)!, 0) / a.length }] : []; });
  const group = (a: typeof perVideo): Group => ({ n: a.length, times: a.length ? Math.round((a.reduce((s, x) => s + x.r, 0) / a.length) * 100) / 100 : 0 });
  const hourOf = (p: Pub) => `${timeOf(p.at, o.tz).slice(0, 2)}:00`;
  const hours = [...new Set(perVideo.map((x) => hourOf(x.p)))].map((h) => ({ hour: h, ...group(perVideo.filter((x) => hourOf(x.p) === h)) })).filter((h) => h.n >= ENOUGH.hour).sort((a, b) => b.times - a.times);
  const first = group(perVideo.filter((x) => x.p.shortId && x.p.opening === 1)); const second = group(perVideo.filter((x) => x.p.shortId && x.p.opening === 2));
  return {
    total: sum(videos.map((v) => v.views)), week: sum(videos.map((v) => v.week)), counted: videos.filter((v) => v.views != null).length, videos, networks,
    top: videos.filter((v) => (v.week ?? 0) > 0).sort((a, b) => b.week! - a.week!).slice(0, 3).map((v) => v.id),
    hours: perVideo.length >= ENOUGH.hours && hours.length >= 2 ? hours : null, hoursNeed: Math.max(0, ENOUGH.hours - perVideo.length),
    openings: { first, second, enough: first.n >= ENOUGH.opening && second.n >= ENOUGH.opening },
  };
}

