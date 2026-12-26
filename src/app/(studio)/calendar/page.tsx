import { Calendar } from '@/components/calendar/Calendar';
import { getDb } from '@/lib/db/client';
import { networksView } from '@/lib/rm/posts';
import { getPublishSettings } from '@/lib/rm/publish-settings';
import { requireActor } from '@/lib/server/session';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requireActor(); const db = await getDb(); const { day } = await searchParams;
  const [settings, nets] = await Promise.all([getPublishSettings(db, actor.orgId), networksView(db, actor)]);
  return <Calendar startDay={day && /^\d{4}-\d\d-\d\d$/.test(day) ? day : null} settings={settings} nets={JSON.parse(JSON.stringify(nets))} />;
}
