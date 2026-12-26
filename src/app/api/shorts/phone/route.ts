import qrcode from 'qrcode-generator';
import { inspectCached, phoneAddress, servePhone } from '@/lib/rm/doctor';
import { accessKey, isLocal } from '@/lib/rm/local';
import { api } from '@/lib/server/api';
import { badRequest, forbidden, notFound, type Actor } from '@/lib/services/context';

const ownerOnly = (a: Actor) => { if (!isLocal()) throw notFound('Phone link'); if (a.role !== 'owner') throw forbidden('Only the owner can link a phone'); };

/** The link holds the studio's key, so it is made on request and shown only to the signed-in owner. */
async function view() {
  const p = await phoneAddress();
  if (!p.serving || !p.url) return { ...p, link: null, qr: null };
  const link = `${p.url}/enter#${accessKey()}`;
  const q = qrcode(0, 'M'); q.addData(link); q.make();
  return { ...p, link, qr: q.createSvgTag({ cellSize: 6, margin: 12, scalable: true }) };
}
export const GET = api(async ({ actor }) => { ownerOnly(actor); return view(); });
export const POST = api(async ({ actor }) => {
  ownerOnly(actor);
  const p = await phoneAddress();
  if (!p.installed) throw badRequest('Tailscale is not installed on this computer');
  if (!p.signedIn) throw badRequest('Sign in to Tailscale on this computer first');
  if (!p.serving) await servePhone().catch((e: Error) => { throw badRequest(e.message); });
  void inspectCached(true);
  return view();
}, { limit: { name: 'phone', max: 20, windowMs: 15 * 60_000 } });
