import { backupNow, backupView, saveBackup } from '@/lib/rm/backup';
import { api } from '@/lib/server/api';

export const GET = api(async ({ db, actor }) => backupView(db, actor));
export const PUT = api(async ({ db, actor, body }) => { await saveBackup(db, actor, body); return backupView(db, actor); });
export const POST = api(async ({ db, actor }) => { await backupNow(db, actor); return backupView(db, actor); }, { limit: { name: 'backup', max: 10, windowMs: 10 * 60_000 } });
