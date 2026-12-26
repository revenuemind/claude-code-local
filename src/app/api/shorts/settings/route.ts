import { creditsToday, exportRoot } from '@/lib/rm/service';
import { getSettings, saveSettings } from '@/lib/rm/settings';
import { api } from '@/lib/server/api';
import { assertCan } from '@/lib/services/context';

export const GET = api(async ({ db, actor }) => {
  assertCan(actor, 'project.read');
  return { settings: await getSettings(db, actor.orgId), usedToday: await creditsToday(db, actor.orgId), exportRoot: exportRoot() };
});
export const PUT = api(async ({ db, actor, body }) => ({ settings: await saveSettings(db, actor, body) }));
