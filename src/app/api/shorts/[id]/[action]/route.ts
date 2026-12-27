import * as s from '@/lib/rm/service';
import { startKit } from '@/lib/rm/kit-service';
import { api } from '@/lib/server/api';
import { notFound, type Actor } from '@/lib/services/context';
import type { DB } from '@/lib/db/client';

const ACTIONS: Record<string, (db: DB, actor: Actor, id: string, body: Record<string, unknown>) => Promise<s.ShortRow>> = {
  advance: s.advance,
  revise: (db, a, id, b) => s.reviseShort(db, a, id, b.note),
  attach: s.attach,
  'quote-avatar': s.quoteAvatar,
  quote: s.decideQuote,
  approve: s.approveShort,
  cancel: s.cancelShort,
  reopen: s.reopenShort,
  retry: s.retryShort,
  offline: s.writeOffline,
  kit: (db, a, id, b) => startKit(db, a, id, b.scene),
};

export const POST = api<{ id: string; action: string }>(async ({ db, actor, params, body }) => {
  const run = Object.hasOwn(ACTIONS, params.action) ? ACTIONS[params.action] : null;
  if (!run) throw notFound('Action');
  return { short: s.shortView(await run(db, actor, params.id, (body ?? {}) as Record<string, unknown>)) };
});
