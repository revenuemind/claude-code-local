/**
 * The numbers screen: how many people saw every video, on every network. A number is here only when a network
 * gave it or the owner typed it in. With nothing posted there are no numbers, and the screen says so.
 */
import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db/client';
import { appSettings, organizations, posts, postStats, publications, rmShorts, socialAccounts } from '../db/schema';
import { isNetwork, network, X_READ_USD } from '../publishing/networks';
import { READERS, type Numbers } from '../publishing/stats';
import { audit } from '../services/audit';
import { assertCan, badRequest, notFound, type Actor } from '../services/context';
import { accountTokens } from '../services/publishing';
import { dayOf } from './calendar';
import { freshTokens } from './posts';
import { getPublishSettings } from './publish-settings';
import { DAY, howOf, summarize, type Pub } from './views-math';

// ───────────────────────── From the database ─────────────────────────

const OUT = ['published', 'processing'];
async function load(db: DB, orgId: string) {
  const rows = await db.select({ t: publications, p: posts, status: socialAccounts.status }).from(publications).innerJoin(posts, eq(posts.id, publications.postId)).leftJoin(socialAccounts, eq(socialAccounts.id, publications.socialAccountId))
    .where(and(eq(publications.orgId, orgId), inArray(publications.status, OUT))).orderBy(desc(publications.updatedAt)).limit(2000);
  return rows.filter((r) => r.status !== 'practice');
}
const KEY = 'rm.views.state';
interface State { at: string; errors: Record<string, string> }
const readState = async (db: DB, org: string) => (await db.select().from(appSettings).where(and(eq(appSettings.key, KEY), eq(appSettings.scope, org))).limit(1))[0]?.value as State | undefined;

export async function viewsView(db: DB, actor: Actor, now = Date.now()) {
  assertCan(actor, 'project.read');
  const [rows, set, state, accounts] = await Promise.all([load(db, actor.orgId), getPublishSettings(db, actor.orgId), readState(db, actor.orgId), db.select({ platform: socialAccounts.platform, status: socialAccounts.status }).from(socialAccounts).where(eq(socialAccounts.orgId, actor.orgId))]);
  const shorts = new Map((rows.length ? await db.select({ id: rmShorts.id, title: rmShorts.title }).from(rmShorts).where(eq(rmShorts.orgId, actor.orgId)) : []).map((s) => [s.id, s.title]));
  const pubs: Pub[] = rows.map(({ t, p }) => ({ id: t.id, postId: p.id, network: t.platform, account: !!t.socialAccountId && !!t.externalPostId, at: (t.scheduledAt && t.scheduledAt < t.updatedAt ? t.scheduledAt : t.updatedAt).toISOString(), url: t.externalUrl, title: (p.shortId && shorts.get(p.shortId)) || p.title || p.caption.split('\n')[0], thumb: p.thumbAssetId, opening: p.opening, shortId: p.shortId }));
  const stats = pubs.length ? await db.select().from(postStats).where(eq(postStats.orgId, actor.orgId)).orderBy(asc(postStats.day)) : [];
  const paid = rows.filter(({ t }) => t.platform === 'x' && t.socialAccountId && t.externalPostId).length;
  return { ...summarize(pubs, stats, { now, tz: set.timeZone }), timeZone: set.timeZone, live: set.live, connected: [...new Set(accounts.filter((a) => a.status !== 'practice').map((a) => a.platform))], at: state?.at ?? null, errors: state?.errors ?? {}, paid: { posts: paid, usd: Math.round(paid * X_READ_USD * 1000) / 1000 } };
}

async function put(db: DB, orgId: string, publicationId: string, day: string, n: Numbers, source: 'network' | 'hand') {
  const set = { ...n, source, at: new Date() };
  await db.insert(postStats).values({ orgId, publicationId, day, ...set }).onConflictDoUpdate({ target: [postStats.publicationId, postStats.day], set });
}

/** A number that the owner read on a network that does not give it to programs. */
export async function saveNumber(db: DB, actor: Actor, input: unknown) {
  assertCan(actor, 'publish');
  const d = z.object({ id: z.string().max(100), views: z.number().int().min(0).max(2_000_000_000).nullable() }).parse(input);
  const [t] = await db.select().from(publications).where(and(eq(publications.id, d.id), eq(publications.orgId, actor.orgId), inArray(publications.status, OUT))).limit(1); if (!t) throw notFound('Network');
  if (howOf({ network: t.platform, account: !!t.socialAccountId && !!t.externalPostId }) === 'network') throw badRequest('This network gives its numbers by itself');
  if (d.views === null) { await db.delete(postStats).where(and(eq(postStats.publicationId, t.id), eq(postStats.source, 'hand'))); return; }
  await put(db, actor.orgId, t.id, dayOf(Date.now(), (await getPublishSettings(db, actor.orgId)).timeZone), { views: d.views, likes: null, comments: null, shares: null }, 'hand');
}

/** Asks every connected network that gives numbers for free. X charges for reading, so it is asked only with the owner's yes to the price. */
export async function pullNumbers(db: DB, orgId: string, o: { paid?: boolean; fetch?: typeof fetch; signal?: AbortSignal } = {}): Promise<State> {
  const rows = (await load(db, orgId)).filter(({ t, status }) => t.externalPostId && t.socialAccountId && status === 'connected' && isNetwork(t.platform) && READERS[t.platform] && (o.paid ? network(t.platform).views === 'paid' : network(t.platform).views !== 'paid') && t.updatedAt.getTime() > Date.now() - 120 * DAY);
  const day = dayOf(Date.now(), (await getPublishSettings(db, orgId)).timeZone); const errors: Record<string, string> = o.paid ? { ...(await readState(db, orgId))?.errors } : {}; delete errors.x;
  for (const id of new Set(rows.map((r) => r.t.socialAccountId!))) {
    const own = rows.filter((r) => r.t.socialAccountId === id); const n = own[0].t.platform as keyof typeof READERS;
    try {
      const tokens = await freshTokens(db, orgId, await accountTokens(db, orgId, id)); if (!tokens) { errors[n] = 'expired'; continue; }
      const got = await READERS[n]!(own.map((r) => ({ id: r.t.externalPostId!, url: r.t.externalUrl })), tokens, { fetch: o.fetch, signal: o.signal });
      for (const r of own) { const x = got.get(r.t.externalPostId!); if (x && Object.values(x).some((v) => v !== null)) await put(db, orgId, r.t.id, day, x, 'network'); }
    } catch (e) { const s = (e as { status?: number | null }).status; errors[n] = s === 401 ? 'expired' : s === 403 || s === 400 ? 'scope' : 'failed'; console.warn(`[views] ${n}:`, (e as Error).message.slice(0, 200)); }
  }
  const state: State = { at: new Date().toISOString(), errors };
  await db.insert(appSettings).values({ key: KEY, scope: orgId, value: state }).onConflictDoUpdate({ target: [appSettings.key, appSettings.scope], set: { value: state } });
  return state;
}
export async function pullNow(db: DB, actor: Actor, input: unknown) {
  assertCan(actor, 'publish');
  const d = z.object({ paid: z.boolean().default(false), approvedUsd: z.number().min(0).default(0) }).parse(input ?? {});
  if (d.paid) { const { usd } = (await viewsView(db, actor)).paid; if (usd > d.approvedUsd + 0.0005) throw badRequest(`cost:${usd}`); await audit(db, actor, 'views.read_paid', undefined, { usd }); }
  await pullNumbers(db, actor.orgId, { paid: d.paid });
}

const g = globalThis as unknown as { __rmViews?: NodeJS.Timeout };
/** Looks every few hours, only in workspaces that have something out there. */
export function startViews(db: DB, every = 10 * 60_000, gap = 3 * 3_600_000) {
  if (g.__rmViews) return;
  const loop = async () => {
    try {
      const since = new Date(Date.now() - 120 * DAY);
      const orgs = await db.selectDistinct({ id: organizations.id }).from(organizations).innerJoin(publications, eq(publications.orgId, organizations.id)).where(and(inArray(publications.status, OUT), gte(publications.updatedAt, since)));
      for (const { id } of orgs) { const s = await readState(db, id); if (!s || Date.now() - Date.parse(s.at) > gap) await pullNumbers(db, id); }
    } catch (e) { console.error('[views]', (e as Error).message); }
    g.__rmViews = setTimeout(loop, every);
  };
  g.__rmViews = setTimeout(loop, 60_000);
}
