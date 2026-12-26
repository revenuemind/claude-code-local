import { updatePost } from '@/lib/rm/posts';
import { api } from '@/lib/server/api';

export const PATCH = api<{ id: string }>(async ({ db, actor, params, body }) => ({ post: await updatePost(db, actor, params.id, body) }));
