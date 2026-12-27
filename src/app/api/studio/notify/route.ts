import qrcode from 'qrcode-generator';
import { notifyView, saveNotify, testNotify } from '@/lib/rm/notify';
import type { DB } from '@/lib/db/client';
import { api } from '@/lib/server/api';
import type { Actor } from '@/lib/services/context';

const view = async (db: DB, actor: Actor) => { const v = await notifyView(db, actor); const q = qrcode(0, 'M'); q.addData(v.app); q.make(); return { ...v, qr: q.createSvgTag({ cellSize: 6, margin: 12, scalable: true }) }; };
export const GET = api(async ({ db, actor }) => view(db, actor));
export const PUT = api(async ({ db, actor, body }) => { await saveNotify(db, actor, body); return view(db, actor); });
/** A test notice, on the owner's press. */
export const POST = api(async ({ db, actor }) => { await testNotify(db, actor); return view(db, actor); }, { limit: { name: 'notify-test', max: 10, windowMs: 10 * 60_000 } });
