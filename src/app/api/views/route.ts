import { pullNow, saveNumber, viewsView } from '@/lib/rm/views';
import { api } from '@/lib/server/api';

export const GET = api(async ({ db, actor }) => viewsView(db, actor));
/** Look at the networks now. */
export const POST = api(async ({ db, actor, body }) => { await pullNow(db, actor, body); return viewsView(db, actor); });
/** A number typed in by the owner. */
export const PUT = api(async ({ db, actor, body }) => { await saveNumber(db, actor, body); return viewsView(db, actor); });
