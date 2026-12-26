import { getPublishSettings, savePublishSettings } from '@/lib/rm/publish-settings';
import { api } from '@/lib/server/api';
import { assertCan } from '@/lib/services/context';

export const GET = api(async ({ db, actor }) => { assertCan(actor, 'project.read'); return { settings: await getPublishSettings(db, actor.orgId) }; });
export const PUT = api(async ({ db, actor, body }) => ({ settings: await savePublishSettings(db, actor, body) }));
