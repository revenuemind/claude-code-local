import { Clients } from '@/components/clients/Clients';
import { getDb } from '@/lib/db/client';
import { clientsView } from '@/lib/rm/clients';
import { requireActor } from '@/lib/server/session';

export default async function Page() {
  const actor = await requireActor();
  return <Clients initial={await clientsView(await getDb(), actor)} />;
}
