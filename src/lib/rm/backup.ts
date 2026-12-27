/**
 * Automatic backup. Once a day everything the studio knows (videos' scripts, calendar, clients, settings, numbers) goes
 * into one small file in data/backups, and only the newest few are kept. With a second folder, for example on another
 * drive, the same file and a copy of every video and recording go there too. Nothing leaves the computer by itself.
 */
import fs from 'node:fs';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db/client';
import { appSettings } from '../db/schema';
import { fromRoot } from '../root';
import { assertCan, badRequest, notFound, type Actor } from '../services/context';
import { ownerActors } from './clients';
import { isLocal } from './local';

export const backupSchema = z.object({ on: z.boolean().default(true), keep: z.number().int().min(1).max(30).default(5), folder: z.string().trim().max(400).default('') });
export type Backup = z.infer<typeof backupSchema>;
interface State { at: string | null; error: string | null; copied: number; full: boolean; tried: string | null }
const K = { settings: 'rm.backup', state: 'rm.backup.state' }; const DAY = 86_400_000;
const NAME = /^studio-\d{4}-\d\d-\d\d-\d{4}\.tar\.gz$/;
/** Never fills a disk: this much always stays free. */
const LEAVE = 1.2e9;
export const backupDir = () => process.env.RM_BACKUP_DIR || fromRoot('data', 'backups');
const storageDir = () => process.env.STORAGE_DIR || fromRoot('storage');

const read = async (db: DB, org: string, key: string) => (await db.select().from(appSettings).where(and(eq(appSettings.key, key), eq(appSettings.scope, org))).limit(1))[0]?.value;
const write = (db: DB, org: string, key: string, value: unknown) => db.insert(appSettings).values({ key, scope: org, value }).onConflictDoUpdate({ target: [appSettings.key, appSettings.scope], set: { value } });
const home = async (db: DB) => (await ownerActors(db))[0]?.orgId ?? null;
const getBackup = async (db: DB, org: string): Promise<Backup> => backupSchema.parse((await read(db, org, K.settings)) ?? {});
const stateOf = async (db: DB, org: string): Promise<State> => ({ at: null, error: null, copied: 0, full: false, tried: null, ...((await read(db, org, K.state)) as Partial<State> | undefined) });
const free = async (dir: string) => { const f = await fs.promises.statfs(dir); return f.bavail * f.bsize; };
const list = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => NAME.test(f)).sort().reverse() : []);
const prune = async (dir: string, keep: number) => { for (const f of list(dir).slice(keep)) await fs.promises.rm(path.join(dir, f), { force: true }); };
const stamp = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;

/** Copies what is not there yet and removes nothing, so a video that was deleted here by mistake is still there. */
async function mirror(from: string, to: string): Promise<{ copied: number; full: boolean }> {
  await fs.promises.mkdir(to, { recursive: true }); let copied = 0; let left = await free(to); const walk = async (rel: string): Promise<boolean> => {
    for (const e of await fs.promises.readdir(path.join(from, rel), { withFileTypes: true })) {
      const r = path.join(rel, e.name); if (e.isDirectory()) { if (!(await walk(r))) return false; continue; } if (!e.isFile()) continue;
      const size = (await fs.promises.stat(path.join(from, r))).size; const there = await fs.promises.stat(path.join(to, r)).catch(() => null); if (there?.size === size) continue;
      if (left - size < LEAVE) return false;
      await fs.promises.mkdir(path.join(to, rel), { recursive: true }); const part = path.join(to, `${r}.part`); await fs.promises.copyFile(path.join(from, r), part); await fs.promises.rename(part, path.join(to, r)); left -= size; copied++;
    }
    return true;
  };
  const done = fs.existsSync(from) ? await walk('') : true; return { copied, full: !done };
}

export async function makeBackup(db: DB, org: string, now = new Date()): Promise<State> {
  const b = await getBackup(db, org); const before = await stateOf(db, org); const dir = backupDir();
  let st: State = { ...before, tried: now.toISOString() };
  try {
    const client = (db as unknown as { $client?: { dumpDataDir?: (c: 'gzip') => Promise<File | Blob>; exec: (q: string) => Promise<unknown> } }).$client;
    if (!client?.dumpDataDir) throw new Error('This database is backed up by its own server');
    await fs.promises.mkdir(dir, { recursive: true }); if ((await free(dir)) < LEAVE) throw new Error('disk');
    await client.exec('CHECKPOINT'); const file = path.join(dir, `studio-${stamp(now)}.tar.gz`); const data = Buffer.from(await (await client.dumpDataDir('gzip')).arrayBuffer());
    await fs.promises.writeFile(`${file}.part`, data, { mode: 0o600 }); await fs.promises.rename(`${file}.part`, file); await prune(dir, b.keep);
    st = { ...st, at: now.toISOString(), error: null };
    if (b.folder) {
      if (!fs.existsSync(b.folder)) throw new Error('folder'); // a drive that is not plugged in now
      await fs.promises.copyFile(file, path.join(b.folder, path.basename(file))); await prune(b.folder, b.keep);
      const m = await mirror(storageDir(), path.join(b.folder, 'files')).catch((e: NodeJS.ErrnoException) => { throw e.code === 'ENOSPC' ? new Error('disk') : e; }); st = { ...st, copied: m.copied, full: m.full };
    }
  } catch (e) { st = { ...st, error: (e as Error).message.slice(0, 200) }; }
  await write(db, org, K.state, st); return st;
}
/** Due a day after the last one, and after a failure an hour later. */
export async function backupStep(db: DB, now = new Date()): Promise<State | null> {
  const org = await home(db); if (!org || !(await getBackup(db, org)).on) return null; const s = await stateOf(db, org);
  if (s.at && now.getTime() - Date.parse(s.at) < DAY && !s.error) return null; if (s.error && s.tried && now.getTime() - Date.parse(s.tried) < DAY / 24) return null;
  return makeBackup(db, org, now);
}

const ownerOnly = async (db: DB, actor: Actor) => { const org = await home(db); if (!isLocal() || !org) throw notFound('Backup'); assertCan(actor, 'engine.manage'); return org; };
export async function backupView(db: DB, actor: Actor) {
  const org = await ownerOnly(db, actor); const dir = backupDir(); const s = await stateOf(db, org);
  return { settings: await getBackup(db, org), ...s, dir, files: list(dir).map((name) => ({ name, mb: Math.round((fs.statSync(path.join(dir, name)).size / 1e6) * 10) / 10 })) };
}
export async function saveBackup(db: DB, actor: Actor, input: unknown) {
  const org = await ownerOnly(db, actor); const v = backupSchema.parse({ ...(await getBackup(db, org)), ...z.record(z.string(), z.unknown()).parse(input) });
  if (v.folder) {
    if (!path.isAbsolute(v.folder)) throw badRequest('backup: full path');
    const inside = path.relative(path.resolve(fromRoot('.')), path.resolve(v.folder)); if (!inside || (!inside.startsWith('..') && !path.isAbsolute(inside))) throw badRequest('backup: same folder');
    const probe = path.join(v.folder, `.rm-${process.pid}`); try { await fs.promises.mkdir(v.folder, { recursive: true }); await fs.promises.writeFile(probe, ''); await fs.promises.rm(probe); } catch { throw badRequest('backup: folder'); }
  }
  await write(db, org, K.settings, v);
}
export async function backupNow(db: DB, actor: Actor) { await makeBackup(db, await ownerOnly(db, actor)); }

const g = globalThis as unknown as { __rmBackup?: NodeJS.Timeout };
export function startBackup(db: DB, every = 10 * 60_000) {
  if (!isLocal() || g.__rmBackup) return;
  const loop = async () => { try { await backupStep(db); } catch (e) { console.error('[backup]', (e as Error).message); } g.__rmBackup = setTimeout(loop, every); };
  g.__rmBackup = setTimeout(loop, 3 * 60_000);
}
