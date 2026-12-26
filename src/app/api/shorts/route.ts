import { createShort, listShorts } from '@/lib/rm/service';
import { api } from '@/lib/server/api';

export const GET = api(async ({ db, actor }) => ({ shorts: await listShorts(db, actor) }));
export const POST = api(async ({ db, actor, body }) => ({ short: await createShort(db, actor, body) }));
