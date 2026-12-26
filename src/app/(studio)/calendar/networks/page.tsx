import { Networks } from '@/components/calendar/Networks';
import { getDb } from '@/lib/db/client';
import { networksView } from '@/lib/rm/posts';
import { requireActor } from '@/lib/server/session';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requireActor(); const q = await searchParams;
  return <Networks initial={JSON.parse(JSON.stringify(await networksView(await getDb(), actor)))} connected={!!q.connected} error={q.oauth_error?.slice(0, 200) ?? null} />;
}
