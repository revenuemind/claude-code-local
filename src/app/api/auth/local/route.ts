import { NextResponse } from 'next/server';
import { enterLocal } from '@/lib/rm/local';
import { api } from '@/lib/server/api';
import { sessionCookieOptions } from '@/lib/server/session';
import { SESSION_COOKIE } from '@/lib/services/auth';

export const POST = api(async ({ db, body, ip, req }) => {
  const token = await enterLocal(db, (body as { key?: unknown } | undefined)?.key, { ip, userAgent: req.headers.get('user-agent') });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return res;
}, { auth: false, limit: { name: 'local', max: 30, windowMs: 15 * 60_000 } });
