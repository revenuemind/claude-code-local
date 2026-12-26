import { liveView } from '@/lib/rm/live';
import { getShort, saveScript, shortView } from '@/lib/rm/service';
import { api } from '@/lib/server/api';
import { assertCan } from '@/lib/services/context';

export const GET = api<{ id: string }>(async ({ db, actor, params }) => {
  assertCan(actor, 'project.read');
  return { short: shortView(await getShort(db, actor.orgId, params.id)), live: liveView(params.id) };
});
export const PUT = api<{ id: string }>(async ({ db, actor, params, body }) => ({ short: shortView(await saveScript(db, actor, params.id, (body as { script?: unknown })?.script)) }));
