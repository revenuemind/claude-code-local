/**
 * Sign-in for the copy that runs on the owner's own computer (RM_LOCAL=1).
 * There is one account and one long random key, kept in data/access-key.txt.
 * The desktop shortcut and the phone link carry the key after the # sign, which
 * browsers never send to a server or write to a log.
 */
import { asc, eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DB } from '../db/client';
import { memberships, users } from '../db/schema';
import { createSession, register } from '../services/auth';
import { AppError } from '../services/context';
import { fromRoot } from '../root';

export const isLocal = () => process.env.RM_LOCAL === '1';
const keyFile = () => process.env.RM_ACCESS_KEY_FILE || fromRoot('data', 'access-key.txt');

export function accessKey(): string {
  const f = keyFile();
  try { const k = fs.readFileSync(f, 'utf8').trim(); if (k.length >= 32) return k; } catch { /* created below */ }
  const k = crypto.randomBytes(32).toString('base64url');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, `${k}\n`, { mode: 0o600 });
  return k;
}

const digest = (s: string) => crypto.createHash('sha256').update(s).digest();

/** Exchanges the key for a session of the owner account, which is created on first use. */
export async function enterLocal(db: DB, key: unknown, meta: { ip?: string | null; userAgent?: string | null }): Promise<string> {
  if (!isLocal()) throw new AppError(404, 'not_found', 'Not found');
  if (typeof key !== 'string' || !crypto.timingSafeEqual(digest(key.trim()), digest(accessKey()))) throw new AppError(401, 'wrong_key', 'This key is not right');
  let [owner] = await db.select().from(users).orderBy(asc(users.createdAt)).limit(1);
  if (!owner) ({ user: owner } = await register(db, { name: 'Studio', email: 'owner@studio.local', password: crypto.randomBytes(32).toString('base64url'), orgName: 'RevenueMind', uiLocale: 'he' }, meta.ip));
  const [m] = await db.select().from(memberships).where(eq(memberships.userId, owner.id)).orderBy(asc(memberships.createdAt)).limit(1);
  return createSession(db, owner.id, m?.orgId ?? null, meta);
}
