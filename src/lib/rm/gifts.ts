/**
 * What a video gives to whoever writes a word in the comments: a guide, a list of prompts, a file. The gifts are kept
 * in the settings of the workspace; a video keeps its own copy, so a change in the list never changes a finished video.
 */
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db/client';
import { rmShorts } from '../db/schema';
import { sameWord } from './captions';
import type { Script } from './types';

export const giftSchema = z.object({
  id: z.string().trim().min(1).max(40),
  title: z.string().trim().min(2).max(40),
  word: z.string().trim().min(1).max(14).refine((w) => !/\s/.test(w), 'The word to comment has to be one word'),
  items: z.array(z.string().trim().max(32)).max(3).default([]).transform((a) => a.filter(Boolean)),
  /** What happens after the comment, shown at the end. */
  line: z.string().trim().max(44).default(''),
});
export type Gift = z.infer<typeof giftSchema>;
export const giftsSchema = z.array(giftSchema).max(20).refine((a) => new Set(a.map((g) => g.id)).size === a.length, 'Two gifts with the same id');

/** Chosen by hand, none at all (null), or left to the studio: the one that waited longest, so that they take turns. */
export async function pickGift(db: DB, orgId: string, gifts: Gift[], choice: string | null | undefined): Promise<Gift | null> {
  if (choice === null || !gifts.length) return null;
  if (choice) return gifts.find((g) => g.id === choice) ?? null;
  if (gifts.length === 1) return gifts[0];
  const rows = await db.select({ gift: rmShorts.gift }).from(rmShorts).where(and(eq(rmShorts.orgId, orgId), isNotNull(rmShorts.gift))).orderBy(desc(rmShorts.createdAt)).limit(100);
  const last = (g: Gift) => { const i = rows.findIndex((r) => (r.gift as { id?: string } | null)?.id === g.id); return i < 0 ? Infinity : i; };
  return gifts.reduce((a, b) => (last(b) > last(a) ? b : a));
}

/** The last scene shows the gift exactly as the owner wrote it, whatever the writer returned. Words that were already recorded stay as they are. */
export function withGift(script: Script, gift: Gift | null): Script {
  if (!gift) return script;
  const scenes = [...script.scenes]; const last = scenes[scenes.length - 1]; const said = last.narration.split(/\s+/).some((w) => sameWord(w, gift.word));
  if (!said && last.visual.type !== 'gift') return script;
  const icon = last.visual.type === 'gift' ? last.visual.icon : 'gift';
  scenes[scenes.length - 1] = { ...last, visual: { type: 'gift', title: gift.title, word: gift.word, items: gift.items, line: gift.line, icon } };
  return { ...script, scenes };
}
