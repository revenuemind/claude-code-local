import { suggestTimes } from '@/lib/rm/posts';
import { api } from '@/lib/server/api';
import { assertCan } from '@/lib/services/context';

export const GET = api(async ({ db, actor, req }) => {
  assertCan(actor, 'project.read');
  const q = req.nextUrl.searchParams; const from = q.get('from');
  return { times: await suggestTimes(db, actor, Number(q.get('count')) || 1, Number(q.get('perDay')) || undefined, from && /^\d{4}-\d\d-\d\d$/.test(from) ? from : undefined) };
});
