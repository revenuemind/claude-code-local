import { z } from 'zod';
import { addIdeas, dailyView, removeIdea, runNow, saveDaily, stopNow, turnDown } from '@/lib/rm/daily';
import { liveView } from '@/lib/rm/live';
import { shortView } from '@/lib/rm/service';
import { api } from '@/lib/server/api';
import type { Actor } from '@/lib/services/context';
import type { DB } from '@/lib/db/client';

const view = async (db: DB, actor: Actor) => { const { rows, ...v } = await dailyView(db, actor); return { ...v, shorts: rows.map((r) => ({ ...shortView(r), shot: liveView(r.id)?.shot ?? null })) }; };
export const GET = api(async ({ db, actor }) => view(db, actor));
export const PUT = api(async ({ db, actor, body }) => { const s = await saveDaily(db, actor, body); if (!s.on) await stopNow(db, actor); return view(db, actor); });
export const POST = api(async ({ db, actor, body }) => {
  const b = z.object({ do: z.enum(['now', 'stop', 'add', 'remove', 'no']), text: z.string().optional(), id: z.string().max(100).optional(), reason: z.string().max(20).optional() }).parse(body);
  if (b.do === 'now') await runNow(db, actor); else if (b.do === 'stop') await stopNow(db, actor); else if (b.do === 'add') await addIdeas(db, actor, b.text ?? ''); else if (b.do === 'remove') await removeIdea(db, actor, b.id); else await turnDown(db, actor, b.id ?? '', b.reason);
  return view(db, actor);
});
