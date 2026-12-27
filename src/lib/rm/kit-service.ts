/** Starting, saving and clearing the other versions of a video. */
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db/client';
import { jobs, rmShorts } from '../db/schema';
import { enqueue } from '../jobs/queue';
import { deleteAsset } from '../services/assets';
import { assertCan, badRequest, type Actor } from '../services/context';
import { getShort, type ShortRow } from './service';
import { scriptSchema } from './types';
import { kitOf, unusedFiles, type Kit } from './versions';

/** Does not touch the video's "last changed" time: the versions are made after it, and the list keeps its order. */
export const setKit = (db: DB, id: string, kit: Kit | null) => db.update(rmShorts).set({ kit: kit as unknown as Record<string, unknown> | null }).where(eq(rmShorts.id, id));
export async function dropFiles(db: DB, actor: Actor, k: Kit | null) { for (const id of await unusedFiles(db, actor.orgId, k)) await deleteAsset(db, actor, id).catch(() => {}); }

/** Makes the pictures and the second opening, or only another second opening when a scene is given. Costs nothing. */
export async function startKit(db: DB, actor: Actor, id: string, scene?: unknown): Promise<ShortRow> {
  assertCan(actor, 'render');
  const s = await getShort(db, actor.orgId, id); if (!s.videoAssetId || !['review', 'approved'].includes(s.status)) throw badRequest('Only a finished video has other versions');
  const n = scriptSchema.parse(s.script).scenes.length; const pick = scene === undefined || scene === null ? undefined : z.number().int().min(1).max(n - 1).parse(scene);
  const now = kitOf(s); const old = s.kit as unknown as Kit | null;
  if (old?.jobId) await db.update(jobs).set({ status: 'canceled', finishedAt: new Date(), lockedAt: null }).where(and(eq(jobs.id, old.jobId), inArray(jobs.status, ['queued', 'running'])));
  const keep = pick !== undefined && now ? now : null;
  if (!keep) await dropFiles(db, actor, old);
  const job = await enqueue(db, { orgId: s.orgId, type: 'short.kit', payload: { shortId: id, ...(pick === undefined ? {} : { scene: pick }) }, createdBy: actor.userId, maxAttempts: 1, priority: 1 });
  await setKit(db, id, { of: s.videoAssetId, state: 'making', at: new Date().toISOString(), jobId: job.id, slides: keep?.slides ?? [], pdf: keep?.pdf ?? null, alt: keep?.alt ?? null });
  return getShort(db, actor.orgId, id);
}
