import { ShortsHome } from '@/components/shorts/ShortsHome';
import type { ShortItem } from '@/components/shorts/lib';
import { getDb } from '@/lib/db/client';
import { listShorts } from '@/lib/rm/service';
import { requireActor } from '@/lib/server/session';

export default async function Page() {
  const actor = await requireActor();
  return <ShortsHome initial={JSON.parse(JSON.stringify(await listShorts(await getDb(), actor))) as ShortItem[]} />;
}
