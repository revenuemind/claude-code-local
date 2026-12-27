import { clientLogo } from '@/lib/rm/clients';
import { api } from '@/lib/server/api';
import { streamAsset } from '@/lib/server/stream';

export const GET = api<{ id: string }>(async ({ db, actor, params, req }) => streamAsset(await clientLogo(db, actor, params.id), req));
