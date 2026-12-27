import { Views } from '@/components/views/Views';
import { getDb } from '@/lib/db/client';
import { viewsView } from '@/lib/rm/views';
import { requireActor } from '@/lib/server/session';

export default async function Page() {
  const actor = await requireActor();
  return <Views initial={await viewsView(await getDb(), actor)} />;
}
