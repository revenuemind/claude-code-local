import { prepareVideo } from '@/lib/rm/posts';
import { api } from '@/lib/server/api';

export const POST = api(async ({ db, actor, body }) => ({ video: await prepareVideo(db, actor, String((body as { assetId?: unknown })?.assetId ?? '')) }));
