import { StudioSettings } from '@/components/shorts/StudioSettings';
import { getDb } from '@/lib/db/client';
import { isLocal } from '@/lib/rm/local';
import { exportRoot } from '@/lib/rm/service';
import { getSettings } from '@/lib/rm/settings';
import { requireActor } from '@/lib/server/session';

export default async function Page() {
  const actor = await requireActor();
  return <StudioSettings initial={await getSettings(await getDb(), actor.orgId)} exportRoot={exportRoot()} local={isLocal() && actor.role === 'owner'} />;
}
