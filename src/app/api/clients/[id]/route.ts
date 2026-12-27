import { clientsView, updateClient } from '@/lib/rm/clients';
import { api } from '@/lib/server/api';

export const PATCH = api<{ id: string }>(async ({ db, actor, params, body }) => { await updateClient(db, actor, params.id, body); return { clients: await clientsView(db, actor) }; });
