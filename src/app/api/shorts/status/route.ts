import { inspectCached } from '@/lib/rm/doctor';
import { api } from '@/lib/server/api';
import { assertCan } from '@/lib/services/context';

export const GET = api(async ({ actor, req }) => {
  assertCan(actor, 'project.read');
  return { parts: await inspectCached(req.nextUrl.searchParams.get('fresh') === '1') };
});
