/**
 * A notice on the owner's phone when videos wait for a yes. It goes through ntfy, a free and open service that needs
 * no account: the phone listens to a long random name that only this studio knows, and the owner can move it to a
 * server of their own. Because the message passes through somebody else's server, it says only how many videos wait:
 * never a title, a client's name or a key. Off until the owner turns it on.
 */
import crypto from 'node:crypto';
import { and, eq, gte, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db/client';
import { appSettings, publications, rmShorts } from '../db/schema';
import { assertCan, badRequest, notFound, type Actor } from '../services/context';
import { timeOf } from './calendar';
import { archivedOrgs, ownerActors } from './clients';
import { phoneAddress } from './doctor';
import { isLocal } from './local';
import { getPublishSettings } from './publish-settings';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const notifySchema = z.object({
  on: z.boolean().default(false),
  server: z.string().trim().max(200).refine((v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.search && !u.username; } catch { return false; } }, 'The address has to start with https://').default('https://ntfy.sh'),
  topic: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/).default(() => `rm-${crypto.randomBytes(18).toString('base64url')}`),
  /** The videos are ready before the owner is up, so the notice waits for the morning. */
  from: time.default('08:00'), to: time.default('22:00'),
});
export type Notify = z.infer<typeof notifySchema>;
interface State { told: string[]; at: string | null; error: string | null }
const K = { settings: 'rm.notify', state: 'rm.notify.state' };
const read = async (db: DB, org: string, key: string) => (await db.select().from(appSettings).where(and(eq(appSettings.key, key), eq(appSettings.scope, org))).limit(1))[0]?.value;
const write = (db: DB, org: string, key: string, value: unknown) => db.insert(appSettings).values({ key, scope: org, value }).onConflictDoUpdate({ target: [appSettings.key, appSettings.scope], set: { value } });
/** One setting for the whole computer, kept with the owner's own workspace. */
const home = async (db: DB) => (await ownerActors(db))[0]?.orgId ?? null;
const stateOf = async (db: DB, org: string): Promise<State> => ({ told: [], at: null, error: null, ...((await read(db, org, K.state)) as Partial<State> | undefined) });

async function getNotify(db: DB, org: string): Promise<Notify> {
  const raw = await read(db, org, K.settings); const s = notifySchema.parse(raw ?? {});
  if (!(raw as Notify | undefined)?.topic) await write(db, org, K.settings, s); // the random name is chosen once
  return s;
}
const ownerOnly = async (db: DB, actor: Actor) => { const org = await home(db); if (!isLocal() || !org) throw notFound('Notices'); assertCan(actor, 'engine.manage'); return org; };

/** What waits for the owner in all workspaces, newest three days only. */
async function waiting(db: DB) {
  const mine = (await ownerActors(db)).map((a) => a.orgId); const old = await archivedOrgs(db, mine); const orgs = mine.filter((o) => !old.has(o)); if (!orgs.length) return { approve: [], post: [], busy: false };
  const since = new Date(Date.now() - 3 * 86_400_000);
  const s = await db.select({ id: rmShorts.id, status: rmShorts.status, video: rmShorts.videoAssetId, daily: rmShorts.daily }).from(rmShorts).where(and(inArray(rmShorts.orgId, orgs), inArray(rmShorts.status, ['review', 'script_review', 'needs_voice', 'needs_cost', 'writing', 'building']), gte(rmShorts.updatedAt, since)));
  const p = await db.select({ id: publications.id }).from(publications).where(and(inArray(publications.orgId, orgs), inArray(publications.status, ['ready', 'missed', 'unsure']), gte(publications.updatedAt, since)));
  // A video that was built again waits again, so its file is part of the mark.
  return { approve: s.filter((x) => !['writing', 'building'].includes(x.status)).map((x) => `${x.id}:${x.status}:${x.video ?? ''}`), post: p.map((x) => x.id), busy: s.some((x) => x.daily && ['writing', 'building'].includes(x.status)) };
}

export function messageOf(approve: number, post: number): string {
  const a = approve === 1 ? 'סרטון אחד מחכה לאישור שלך' : approve > 1 ? `${approve} סרטונים מחכים לאישור שלך` : '';
  const p = post === 1 ? 'פרסום אחד מחכה שתעלה אותו' : post > 1 ? `${post} פרסומים מחכים שתעלה אותם` : '';
  return [a, p].filter(Boolean).join('. ');
}
type Fetch = typeof fetch;
async function send(n: Notify, message: string, click: string | null, f: Fetch = fetch) {
  const r = await f(n.server.replace(/\/+$/, '/').replace(/([^/])$/, '$1/'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ topic: n.topic, title: 'Revenue Mind Video Studio', message, tags: ['clapper'], ...(click ? { click } : {}) }), signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`the server answered ${r.status}`);
}
const linkTo = async (page: string) => { const p = await phoneAddress().catch(() => null); return p?.serving && p.url ? `${p.url}${page}` : null; };

export interface NotifyTools { now?: number; fetch?: Fetch; link?: (page: string) => Promise<string | null> }
/** Looks once. Sends one notice for everything that is new, inside the hours that were chosen. */
export async function notifyStep(db: DB, o: NotifyTools = {}): Promise<'off' | 'nothing' | 'later' | 'sent' | 'failed'> {
  const org = await home(db); if (!org) return 'off'; const n = await getNotify(db, org); if (!n.on) return 'off';
  const w = await waiting(db); const st = await stateOf(db, org); const told = new Set(st.told);
  const a = w.approve.filter((x) => !told.has(x)); const p = w.post.filter((x) => !told.has(x)); if (!a.length && !p.length) return 'nothing';
  const now = timeOf(o.now ?? Date.now(), (await getPublishSettings(db, org)).timeZone); if (now < n.from || now >= n.to) return 'later';
  if (w.busy && !p.length) return 'later'; // the rest of this morning's videos are on their way: one notice for all of them
  try {
    await send(n, messageOf(w.approve.length, w.post.length), await (o.link ?? linkTo)(w.approve.length ? '/daily' : '/calendar'), o.fetch);
    await write(db, org, K.state, { told: [...w.approve, ...w.post].slice(-400), at: new Date().toISOString(), error: null } satisfies State); return 'sent';
  } catch (e) { await write(db, org, K.state, { ...st, error: (e as Error).message.slice(0, 200) }); return 'failed'; }
}

export async function notifyView(db: DB, actor: Actor) {
  const org = await ownerOnly(db, actor); const n = await getNotify(db, org); const st = await stateOf(db, org); const host = new URL(n.server).host;
  return { settings: n, at: st.at, error: st.error, app: `ntfy://${host}/${n.topic}?display=RM%20Video%20Studio`, web: `${n.server.replace(/\/+$/, '')}/${n.topic}` };
}
export async function saveNotify(db: DB, actor: Actor, input: unknown) {
  const org = await ownerOnly(db, actor); const before = await getNotify(db, org); const value = notifySchema.parse({ ...before, ...z.record(z.string(), z.unknown()).parse(input) });
  if (value.from >= value.to) throw badRequest('The hours do not fit');
  await write(db, org, K.settings, value);
  // What already waits was seen on the screen where this was turned on.
  if (value.on && !before.on) { const w = await waiting(db); await write(db, org, K.state, { told: [...w.approve, ...w.post], at: null, error: null } satisfies State); }
}
/** Sent only on the owner's press, to see that the phone gets it. */
export async function testNotify(db: DB, actor: Actor, o: NotifyTools = {}) {
  const org = await ownerOnly(db, actor); const n = await getNotify(db, org);
  try { await send(n, 'הטלפון מחובר. כאן תופיע התראה כשסרטון מחכה לאישור.', await (o.link ?? linkTo)('/daily'), o.fetch); } catch (e) { throw badRequest(`notify: ${(e as Error).message}`); }
  await write(db, org, K.state, { ...(await stateOf(db, org)), at: new Date().toISOString(), error: null });
}
const g = globalThis as unknown as { __rmNotify?: NodeJS.Timeout };
export function startNotify(db: DB, every = 60_000) {
  if (!isLocal() || g.__rmNotify) return;
  const loop = async () => { try { await notifyStep(db); } catch (e) { console.error('[notify]', (e as Error).message); } g.__rmNotify = setTimeout(loop, every); };
  g.__rmNotify = setTimeout(loop, 20_000);
}
