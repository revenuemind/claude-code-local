import { notFound } from 'next/navigation';
import type { Short } from '@/components/shorts/lib';
import { ShortPage } from '@/components/shorts/ShortPage';
import { getDb } from '@/lib/db/client';
import { creditsToday, getShort, shortView } from '@/lib/rm/service';
import { getSettings } from '@/lib/rm/settings';
import { requireActor } from '@/lib/server/session';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor(); const db = await getDb();
  const row = await getShort(db, actor.orgId, (await params).id).catch(() => null);
  if (!row) notFound();
  const [used, st] = await Promise.all([creditsToday(db, actor.orgId), getSettings(db, actor.orgId)]);
  return <ShortPage key={row.id} initial={JSON.parse(JSON.stringify(shortView(row))) as Short} usedToday={used} dailyCredits={st.dailyCredits} />;
}
