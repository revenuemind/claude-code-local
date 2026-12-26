import { z } from 'zod';
import { addPractice, connectFields, networksView } from '@/lib/rm/posts';
import { saveOauthApp } from '@/lib/rm/publish-settings';
import { OAUTH_PLATFORMS } from '@/lib/publishing/oauth';
import { api } from '@/lib/server/api';

export const GET = api(async ({ db, actor }) => ({ networks: await networksView(db, actor) }));
export const POST = api(async ({ db, actor, body }) => {
  const b = z.object({ network: z.string().max(40), do: z.enum(['app', 'connect', 'practice']), fields: z.record(z.string(), z.string()).default({}) }).parse(body);
  if (b.do === 'app') await saveOauthApp(db, actor, z.enum(OAUTH_PLATFORMS).parse(b.network), b.fields);
  else if (b.do === 'connect') await connectFields(db, actor, b.network, b.fields);
  else await addPractice(db, actor, b.network);
  return { networks: await networksView(db, actor) };
});
