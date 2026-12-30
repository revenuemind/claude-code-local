/** Per-workspace settings of the short-video studio (stored in app_settings, one row per organization). */
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db/client';
import { localServer, VOICE_NAMES } from './voice';
import { appSettings } from '../db/schema';
import { giftsSchema } from './gifts';
import { STYLES } from './types';
import { assertCan, type Actor } from '../services/context';

export const settingsSchema = z.object({
  brief: z.string().trim().max(3000).default('RevenueMind, סוכנות דיגיטל שבונה לעסקים סוכנים קוליים, אוטומציות, מערכות לניהול לקוחות ואתרים. הקהל: בעלי עסקים קטנים ובינוניים.'),
  codeWord: z.string().trim().max(14).default('סוכן'),
  /** Higgsfield credits a day that may be approved for the talking avatar. */
  dailyCredits: z.number().int().min(0).max(5000).default(30),
  avatarQuality: z.enum(['1080p', '720p']).default('1080p'),
  avatarImageRef: z.string().trim().max(120).default(''),
  elevenVoiceId: z.string().trim().max(120).default(''),
  /** The free narration: 'blue' is installed with `npm run rm:voice`, 'server' is a voice program that already runs on this computer. */
  voiceEngine: z.enum(['blue', 'server']).default('blue'),
  voiceName: z.enum(VOICE_NAMES).catch('daniel').default('daniel'),
  voiceSpeed: z.number().min(0.7).max(1.4).default(1),
  voiceServer: z.string().trim().max(200).default('http://127.0.0.1:3900/v1').refine((x) => !!localServer(x), 'The voice program has to run on this computer'),
  serverVoice: z.string().trim().max(120).default(''),
  defaultPresenterAssetId: z.string().max(80).nullable().default(null),
  presenterFaceY: z.number().int().min(100).max(1500).default(420),
  /** How new videos look, the daily ones too. */
  style: z.enum(STYLES).default('classic'),
  gifts: giftsSchema.default([]),
});
export type RmSettings = z.infer<typeof settingsSchema>;
const KEY = 'rm.settings';

export async function getSettings(db: DB, orgId: string): Promise<RmSettings> {
  const [row] = await db.select().from(appSettings).where(and(eq(appSettings.key, KEY), eq(appSettings.scope, orgId))).limit(1);
  return settingsSchema.parse(row?.value ?? {});
}
export async function saveSettings(db: DB, actor: Actor, input: unknown): Promise<RmSettings> {
  assertCan(actor, 'engine.manage');
  // Only the fields that were sent change; the schema's defaults must not overwrite the rest.
  const value = settingsSchema.parse({ ...(await getSettings(db, actor.orgId)), ...z.record(z.string(), z.unknown()).parse(input) });
  await db.insert(appSettings).values({ key: KEY, scope: actor.orgId, value }).onConflictDoUpdate({ target: [appSettings.key, appSettings.scope], set: { value } });
  return value;
}
