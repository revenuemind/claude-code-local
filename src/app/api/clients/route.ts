import { clientsView, createClient } from '@/lib/rm/clients';
import { api } from '@/lib/server/api';

export const GET = api(async ({ db, actor }) => ({ clients: await clientsView(db, actor) }));
export const POST = api(async ({ db, actor, body }) => { const id = await createClient(db, actor, body); return { id, clients: await clientsView(db, actor) }; });
