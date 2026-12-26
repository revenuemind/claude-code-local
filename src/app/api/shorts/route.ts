import { liveView } from '@/lib/rm/live';
import { createShort, listShorts } from '@/lib/rm/service';
import { api } from '@/lib/server/api';

export const GET = api(async ({ db, actor }) => ({ shorts: (await listShorts(db, actor)).map((s) => ({ ...s, shot: liveView(s.id)?.shot ?? null })) }));
export const POST = api(async ({ db, actor, body }) => ({ short: await createShort(db, actor, body) }));
