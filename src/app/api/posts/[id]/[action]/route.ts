import { actOnPost } from '@/lib/rm/posts';
import { api } from '@/lib/server/api';

export const POST = api<{ id: string; action: string }>(async ({ db, actor, params, body }) => ({ post: await actOnPost(db, actor, params.id, params.action, body) }));
