import { studioVideos } from '@/lib/rm/posts';
import { api } from '@/lib/server/api';
import { assertCan } from '@/lib/services/context';

export const GET = api(async ({ db, actor }) => { assertCan(actor, 'project.read'); return { videos: await studioVideos(db, actor) }; });
