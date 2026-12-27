import { archivedOrgs } from '@/lib/rm/clients';
import { api } from '@/lib/server/api';
import { listMyOrgs, updateProfile } from '@/lib/services/auth';

export const GET = api(async ({ db, actor }) => { const orgs = await listMyOrgs(db, actor.userId); const old = await archivedOrgs(db, orgs.map((o) => o.id)); return { actor, orgs: orgs.filter((o) => o.id === actor.orgId || !old.has(o.id)) }; });
export const PATCH = api(async ({ db, actor, body }) => { await updateProfile(db, actor, body as never); return { ok: true }; });
