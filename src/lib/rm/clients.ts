/**
 * Clients: every client is a separate workspace with its own look, videos, topics, calendar, network accounts and
 * numbers. Nothing passes from one to another. The owner's own business is the first workspace.
 */
import { and, asc, count, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db/client';
import { appSettings, assets, memberships, organizations, publications, rmShorts, socialAccounts, users } from '../db/schema';
import { audit } from '../services/audit';
import { createAssetFromFile, getAsset } from '../services/assets';
import { createOrganization, listMyOrgs } from '../services/auth';
import { assertCan, badRequest, notFound, type Actor } from '../services/context';
import { storage } from '../storage';
import type { Look } from './look';

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const lookSchema = z.object({
  /** Set for a workspace that was made for a client. The owner's own one has no such mark. */
  client: z.boolean().default(false), archived: z.boolean().default(false),
  logoAssetId: z.string().max(100).nullable().default(null), primary: color.nullable().default(null), accent: color.nullable().default(null),
});
export type ClientLook = z.infer<typeof lookSchema>;
const KEY = 'rm.look';
const read = async (db: DB, org: string, key: string) => (await db.select().from(appSettings).where(and(eq(appSettings.key, key), eq(appSettings.scope, org))).limit(1))[0]?.value;
const write = (db: DB, org: string, key: string, value: unknown) => db.insert(appSettings).values({ key, scope: org, value }).onConflictDoUpdate({ target: [appSettings.key, appSettings.scope], set: { value } });

export const getLook = async (db: DB, org: string): Promise<ClientLook> => lookSchema.parse((await read(db, org, KEY)) ?? {});
/** Clients that were put aside. */
export async function archivedOrgs(db: DB, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set(); const rows = await db.select().from(appSettings).where(and(eq(appSettings.key, KEY), inArray(appSettings.scope, ids)));
  return new Set(rows.filter((r) => (r.value as Partial<ClientLook>).archived).map((r) => r.scope));
}
export const orgName = async (db: DB, org: string) => (await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, org)).limit(1))[0]?.name ?? '';
/** What the video template needs. The owner's own workspace keeps the look it always had until one is chosen. */
export async function videoLook(db: DB, org: string, file: (assetId: string) => Promise<string | null>): Promise<Look | null> {
  const l = await getLook(db, org); if (!l.client && !l.logoAssetId && !l.primary) return null;
  return { name: l.client ? await orgName(db, org) : undefined, logo: l.logoAssetId ? await file(l.logoAssetId) : null, primary: l.primary, accent: l.accent };
}
/** The workspace of the owner's own business: the first one that this person has. */
export async function firstOrg(db: DB, userId: string): Promise<string | null> {
  return (await db.select({ id: memberships.orgId }).from(memberships).where(eq(memberships.userId, userId)).orderBy(asc(memberships.createdAt)).limit(1))[0]?.id ?? null;
}

const input = z.object({
  name: z.string().trim().min(1).max(60), about: z.string().trim().max(3000), codeWord: z.string().trim().max(14),
  primary: color.nullable(), accent: color.nullable(), logoAssetId: z.string().max(100).nullable(), archived: z.boolean(),
}).partial();
type Input = z.infer<typeof input>;

/** The logo is uploaded in the workspace that is open, and the client keeps a copy of its own. */
async function ownLogo(db: DB, actor: Actor, to: string, id: string): Promise<string> {
  const a = await getAsset(db, actor.orgId, id).catch(() => getAsset(db, to, id)); if (!a.mimeType.startsWith('image/')) throw badRequest('The logo has to be a picture');
  if (a.orgId === to) return a.id;
  return (await createAssetFromFile(db, { orgId: to, createdBy: actor.userId, name: a.name, filePath: await storage().localPath(a.storageKey), mimeType: a.mimeType, kind: 'image', source: 'upload' })).id;
}
async function memberOf(db: DB, actor: Actor, org: string) {
  const [m] = await db.select().from(memberships).where(and(eq(memberships.orgId, org), eq(memberships.userId, actor.userId))).limit(1); if (!m) throw notFound('Client');
  if (!['owner', 'admin'].includes(m.role)) throw notFound('Client');
}

export async function createClient(db: DB, actor: Actor, body: unknown): Promise<string> {
  assertCan(actor, 'engine.manage'); const d = input.required({ name: true }).parse(body);
  if ((await listMyOrgs(db, actor.userId)).some((o) => o.name.trim().toLowerCase() === d.name.toLowerCase())) throw badRequest('There is already a client with this name');
  // Only the voice comes along: which program reads, and how fast. The business text, the word and the presenter are the client's own.
  const mine = ((await read(db, actor.orgId, 'rm.settings')) ?? {}) as Record<string, unknown>; const voice = Object.fromEntries(['voiceEngine', 'voiceName', 'voiceSpeed', 'voiceServer', 'serverVoice'].filter((k) => k in mine).map((k) => [k, mine[k]]));
  const org = await createOrganization(db, actor.userId, d.name);
  await write(db, org.id, KEY, lookSchema.parse({ client: true, primary: d.primary ?? null, accent: d.accent ?? null, logoAssetId: d.logoAssetId ? await ownLogo(db, actor, org.id, d.logoAssetId) : null }));
  await write(db, org.id, 'rm.settings', { ...voice, brief: d.about ?? '', codeWord: d.codeWord ?? '' });
  // Every video uses the owner's Claude plan and the computer's time, so a client's daily videos start only on a press.
  await write(db, org.id, 'rm.daily', { on: false });
  await audit(db, { ...actor, orgId: org.id }, 'client.create', { type: 'organization', id: org.id });
  return org.id;
}

export async function updateClient(db: DB, actor: Actor, org: string, body: unknown) {
  await memberOf(db, actor, org); const d: Input = input.parse(body); const now = await getLook(db, org);
  if (d.name) await db.update(organizations).set({ name: d.name }).where(eq(organizations.id, org));
  if (d.about !== undefined || d.codeWord !== undefined) await write(db, org, 'rm.settings', { ...((await read(db, org, 'rm.settings')) as object | undefined), ...(d.about !== undefined ? { brief: d.about } : {}), ...(d.codeWord !== undefined ? { codeWord: d.codeWord } : {}) });
  if (d.archived && !now.client) throw badRequest('Your own business stays');
  if (d.archived) {
    // Nothing is deleted. It only stops: no daily videos and no posting.
    for (const [key, off] of [['rm.daily', { on: false }], ['rm.publish', { live: false }]] as const) await write(db, org, key, { ...((await read(db, org, key)) as object | undefined), ...off });
  }
  await write(db, org, KEY, { ...now, ...(d.primary !== undefined ? { primary: d.primary } : {}), ...(d.accent !== undefined ? { accent: d.accent } : {}), ...(d.archived !== undefined ? { archived: d.archived } : {}), ...(d.logoAssetId !== undefined ? { logoAssetId: d.logoAssetId ? await ownLogo(db, actor, org, d.logoAssetId) : null } : {}) });
  await audit(db, { ...actor, orgId: org }, 'client.update', { type: 'organization', id: org });
}

export async function clientsView(db: DB, actor: Actor) {
  const orgs = await listMyOrgs(db, actor.userId); const ids = orgs.map((o) => o.id); const main = await firstOrg(db, actor.userId);
  const rows = await db.select().from(appSettings).where(and(inArray(appSettings.scope, ids), inArray(appSettings.key, [KEY, 'rm.settings', 'rm.daily', 'rm.publish'])));
  const get = (org: string, key: string) => (rows.find((r) => r.scope === org && r.key === key)?.value ?? {}) as Record<string, unknown>;
  const shorts = await db.select({ org: rmShorts.orgId, status: rmShorts.status, n: count() }).from(rmShorts).where(inArray(rmShorts.orgId, ids)).groupBy(rmShorts.orgId, rmShorts.status);
  const sched = await db.select({ org: publications.orgId, n: count() }).from(publications).where(and(inArray(publications.orgId, ids), eq(publications.status, 'scheduled'))).groupBy(publications.orgId);
  const accs = await db.select({ org: socialAccounts.orgId, platform: socialAccounts.platform }).from(socialAccounts).where(and(inArray(socialAccounts.orgId, ids), ne(socialAccounts.status, 'practice'), isNotNull(socialAccounts.encryptedTokens)));
  const sum = (org: string, st: string[]) => shorts.filter((x) => x.org === org && st.includes(x.status)).reduce((a, x) => a + x.n, 0);
  return orgs.map((o) => {
    const l = lookSchema.parse(get(o.id, KEY)); const s = get(o.id, 'rm.settings');
    return {
      id: o.id, name: o.name, main: o.id === main, current: o.id === actor.orgId, manage: ['owner', 'admin'].includes(o.role), archived: l.archived, hasLogo: !!l.logoAssetId, logoStamp: l.logoAssetId?.slice(0, 8) ?? null, primary: l.primary, accent: l.accent,
      about: typeof s.brief === 'string' ? s.brief : '', codeWord: typeof s.codeWord === 'string' ? s.codeWord : '', daily: get(o.id, 'rm.daily').on !== undefined ? !!get(o.id, 'rm.daily').on : o.id === main, live: !!get(o.id, 'rm.publish').live,
      waiting: sum(o.id, ['review', 'script_review', 'needs_voice', 'needs_cost']), approved: sum(o.id, ['approved']), working: sum(o.id, ['writing', 'building']), scheduled: sched.find((x) => x.org === o.id)?.n ?? 0, networks: [...new Set(accs.filter((a) => a.org === o.id).map((a) => a.platform))],
    };
  }).sort((a, b) => Number(b.main) - Number(a.main) || Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name));
}
/** The logo file of one of the owner's workspaces, also when another one is open. */
export async function clientLogo(db: DB, actor: Actor, org: string) {
  await memberOf(db, actor, org); const id = (await getLook(db, org)).logoAssetId; if (!id) throw notFound('Logo');
  return (await db.select().from(assets).where(and(eq(assets.id, id), eq(assets.orgId, org))).limit(1))[0] ?? (() => { throw notFound('Logo'); })();
}

/** Every workspace of the person whose computer this is, the owner's own first. */
export async function ownerActors(db: DB): Promise<Actor[]> {
  const [u] = await db.select().from(users).orderBy(asc(users.createdAt)).limit(1); if (!u) return [];
  const rows = await db.select({ role: memberships.role, id: organizations.id, name: organizations.name }).from(memberships).innerJoin(organizations, eq(organizations.id, memberships.orgId)).where(eq(memberships.userId, u.id)).orderBy(asc(memberships.createdAt));
  return rows.map((m) => ({ userId: u.id, email: u.email, name: u.name, orgId: m.id, orgName: m.name, role: m.role as Actor['role'], isPlatformAdmin: false, uiLocale: 'he' }));
}
