import { liveShot } from '@/lib/rm/live';
import { getShort } from '@/lib/rm/service';
import { api } from '@/lib/server/api';
import { assertCan } from '@/lib/services/context';

/** The newest frame of a video that is being built. */
export const GET = api<{ id: string }>(async ({ db, actor, params }) => {
  assertCan(actor, 'project.read');
  await getShort(db, actor.orgId, params.id);
  const jpg = await liveShot(params.id);
  if (!jpg) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(jpg), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, no-store' } });
});
