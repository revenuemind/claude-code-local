/** Posting settings and the owner's own app codes, per workspace. Kept apart from the studio settings, so that saving one never touches the other. */
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db/client';
import { appSettings } from '../db/schema';
import { envApp, type OAuthApp, type OAuthPlatform } from '../publishing/oauth';
import { decryptSecret, encryptSecret } from '../security/crypto';
import { assertCan, badRequest, type Actor } from '../services/context';
import { audit } from '../services/audit';
import { DEFAULT_HOURS } from './calendar';
import { getLook, ownerActors } from './clients';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const day = z.array(time).max(12).transform((a) => [...new Set(a)].sort());
export const publishSchema = z.object({
  /** The main switch. While it is off nothing leaves the computer, whatever is in the calendar. */
  live: z.boolean().default(false),
  timeZone: z.string().max(60).refine((v) => { try { new Intl.DateTimeFormat('en', { timeZone: v }); return true; } catch { return false; } }, 'unknown time zone').default('Asia/Jerusalem'),
  hours: z.object({ 0: day, 1: day, 2: day, 3: day, 4: day, 5: day, 6: day }).default(DEFAULT_HOURS),
  /** The networks that are ticked for a new video. */
  networks: z.array(z.string().max(40)).max(30).default(['youtube', 'instagram', 'tiktok', 'facebook']),
  /** Which opening a studio video goes out with. 'turns' = one video like this and one like that. */
  openings: z.enum(['turns', 'first', 'second']).default('turns'),
  /** How late a post may still go out by itself after the computer was off. */
  lateMinutes: z.number().int().min(5).max(24 * 60).default(60),
});
export type PublishSettings = z.infer<typeof publishSchema>;
const KEY = 'rm.publish'; const APPS = 'rm.publish.apps';

const read = async (db: DB, org: string, key: string) => (await db.select().from(appSettings).where(and(eq(appSettings.key, key), eq(appSettings.scope, org))).limit(1))[0]?.value;
const write = (db: DB, org: string, key: string, value: unknown) => db.insert(appSettings).values({ key, scope: org, value }).onConflictDoUpdate({ target: [appSettings.key, appSettings.scope], set: { value } });

export async function getPublishSettings(db: DB, orgId: string): Promise<PublishSettings> { return publishSchema.parse((await read(db, orgId, KEY)) ?? {}); }
export async function savePublishSettings(db: DB, actor: Actor, input: unknown): Promise<PublishSettings> {
  assertCan(actor, 'publish.accounts');
  const before = await getPublishSettings(db, actor.orgId);
  const value = publishSchema.parse({ ...before, ...z.record(z.string(), z.unknown()).parse(input) });
  await write(db, actor.orgId, KEY, value);
  if (before.live !== value.live) await audit(db, actor, value.live ? 'publish.switch_on' : 'publish.switch_off');
  return value;
}

/** Facebook and Instagram are one Meta app. */
const appKey = (p: OAuthPlatform) => (p === 'instagram' || p === 'facebook' ? 'meta' : p);
export async function oauthApp(db: DB, orgId: string, p: OAuthPlatform): Promise<OAuthApp | null> {
  // A client's accounts are connected through the app that the studio's owner already has, unless the client has one.
  const all = async (org: string) => ((await read(db, org, APPS)) as Record<string, string> | undefined)?.[appKey(p)];
  let own = await all(orgId); if (!own && (await getLook(db, orgId)).client) { const main = (await ownerActors(db))[0]; if (main && main.orgId !== orgId) own = await all(main.orgId); }
  return own ? (JSON.parse(decryptSecret(own)) as OAuthApp) : envApp(p);
}
export async function saveOauthApp(db: DB, actor: Actor, p: OAuthPlatform, input: unknown) {
  assertCan(actor, 'publish.accounts');
  const a = z.object({ clientId: z.string().trim().min(4).max(400), clientSecret: z.string().trim().min(4).max(400) }).safeParse(input);
  if (!a.success) throw badRequest('Both codes are needed');
  await write(db, actor.orgId, APPS, { ...((await read(db, actor.orgId, APPS)) as object | undefined), [appKey(p)]: encryptSecret(JSON.stringify(a.data)) });
  await audit(db, actor, 'publish.app_saved', undefined, { platform: p });
}
