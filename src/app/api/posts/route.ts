import { createPosts, listPosts, waitingPosts } from '@/lib/rm/posts';
import { api } from '@/lib/server/api';

export const GET = api(async ({ db, actor, req }) => {
  const q = req.nextUrl.searchParams; const at = (k: string) => { const d = new Date(q.get(k) ?? ''); return Number.isNaN(d.getTime()) ? undefined : d; };
  const [posts, waiting] = await Promise.all([listPosts(db, actor, { from: at('from'), to: at('to'), shortId: q.get('shortId') ?? undefined }), q.get('shortId') ? [] : waitingPosts(db, actor)]);
  return { posts, waiting };
});
export const POST = api(async ({ db, actor, body }) => ({ posts: await createPosts(db, actor, body) }));
