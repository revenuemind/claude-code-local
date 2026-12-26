import { api } from '@/lib/server/api';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { OAUTH_PLATFORMS } from '@/lib/publishing/oauth';
import { startOAuth } from '@/lib/services/publishing';

export const GET = api<{ platform: string }>(async ({ db, actor, params }) => {
  const platform = z.enum(OAUTH_PLATFORMS).parse(params.platform);
  return NextResponse.redirect(await startOAuth(db, actor, platform));
});
