/** The other versions of a finished video: where they are kept, and which file goes out. The making itself is in kit.ts. */
import { and, eq, inArray, ne } from 'drizzle-orm';
import type { DB } from '../db/client';
import { posts, rmShorts } from '../db/schema';
import { badRequest } from '../services/context';
import type { Cut } from './kit';

type Row = typeof rmShorts.$inferSelect;
export interface Kit {
  /** The finished video that these belong to. After a new version of the video they are made again. */
  of: string; state: 'making' | 'ready' | 'failed'; at: string; jobId?: string; error?: string;
  slides: string[]; pdf: string | null;
  alt: (Cut & { assetId: string }) | null;
}
/** Null when nothing was made yet, or when it belongs to an older version of the video. */
export const kitOf = (s: Pick<Row, 'kit' | 'videoAssetId'>): Kit | null => { const k = s.kit as unknown as Kit | null; return k && k.of === s.videoAssetId ? k : null; };

export function videoFor(s: Row, opening: 1 | 2): string {
  if (opening === 1) return s.videoAssetId!;
  const alt = kitOf(s)?.alt; if (!alt) throw badRequest('The second opening is not ready yet');
  return alt.assetId;
}
/** Files of an older set that nothing in the calendar still points to. The disk of a home computer is small. */
export async function unusedFiles(db: DB, orgId: string, k: Kit | null): Promise<string[]> {
  if (!k) return [];
  const all = [...k.slides, ...(k.pdf ? [k.pdf] : []), ...(k.alt ? [k.alt.assetId] : [])]; if (!all.length) return [];
  const kept = new Set((await db.select({ id: posts.videoAssetId }).from(posts).where(and(eq(posts.orgId, orgId), inArray(posts.videoAssetId, all), ne(posts.status, 'canceled')))).map((r) => r.id));
  return all.filter((id) => !kept.has(id));
}
