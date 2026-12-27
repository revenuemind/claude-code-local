/** The notice on the phone (against a stand-in server) and the backup, from making one to going back to it. */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDb, type DB } from '../src/lib/db/client';
import { ensureSeed } from '../src/lib/db/seed';
import { rmShorts } from '../src/lib/db/schema';
import { backupNow, backupStep, backupView, saveBackup } from '../src/lib/rm/backup';
import { createClient, updateClient } from '../src/lib/rm/clients';
import { messageOf, notifyStep, notifyView, saveNotify, testNotify } from '../src/lib/rm/notify';
import { createShort, patchShort } from '../src/lib/rm/service';
import type { Actor } from '../src/lib/services/context';
import { testActor, testDb } from './helpers';

const NOON = Date.parse('2026-12-27T10:00:00Z');
const mk = async (db: DB, a: Actor, org: string, status: string, daily = false) => { const s = await createShort(db, { ...a, orgId: org }, { kind: 'topic', text: 'נושא סודי של לקוח', voiceMode: 'none', seconds: 30 } as never); const id = (s as { id: string }).id; await patchShort(db, id, { status, ...(daily ? { daily: { day: '2026-12-27', own: false } } : {}) } as never); return id; };
beforeEach(() => { process.env.RM_LOCAL = '1'; }); afterEach(() => { delete process.env.RM_LOCAL; });

describe('the notice on the phone', () => {
  let db: DB; let close: () => Promise<void>; let a: Actor; let sent: Array<{ url: string; body: Record<string, unknown> }>; let answer = 200;
  const o = (now = NOON) => ({ now, link: async () => null, fetch: (async (url: string, init: RequestInit) => { sent.push({ url, body: JSON.parse(String(init.body)) }); return new Response('{}', { status: answer }); }) as unknown as typeof fetch });
  beforeEach(async () => { ({ db, close } = await testDb()); a = await testActor(db, { name: 'Owner' }); sent = []; answer = 200; }); afterEach(() => close());

  it('is off until it is turned on, and does not tell about what was already waiting', async () => {
    await mk(db, a, a.orgId, 'review'); expect(await notifyStep(db, o())).toBe('off'); await saveNotify(db, a, { on: true }); expect(await notifyStep(db, o())).toBe('nothing'); expect(sent).toHaveLength(0);
  });
  it('sends one message for all workspaces that says only how many wait', async () => {
    await saveNotify(db, a, { on: true }); const x = await createClient(db, a, { name: 'לקוח חשוב' }); await mk(db, a, a.orgId, 'review'); await mk(db, a, x, 'review');
    expect(await notifyStep(db, o())).toBe('sent'); expect(await notifyStep(db, o())).toBe('nothing'); expect(sent).toHaveLength(1);
    const { topic } = (await notifyView(db, a)).settings; expect(topic).toMatch(/^rm-[\w-]{20,}$/); expect(sent[0]).toMatchObject({ url: 'https://ntfy.sh/', body: { topic, message: '2 סרטונים מחכים לאישור שלך' } }); expect(JSON.stringify(sent)).not.toMatch(/סודי|לקוח חשוב/);
  });
  it('waits for the morning, and until all the videos of the day are ready', async () => {
    await saveNotify(db, a, { on: true }); await mk(db, a, a.orgId, 'review', true); const second = await mk(db, a, a.orgId, 'building', true);
    expect(await notifyStep(db, o(Date.parse('2026-12-27T04:00:00Z')))).toBe('later'); expect(await notifyStep(db, o())).toBe('later'); await patchShort(db, second, { status: 'review' });
    expect(await notifyStep(db, o(Date.parse('2026-12-27T20:30:00Z')))).toBe('later'); expect(await notifyStep(db, o())).toBe('sent'); expect(sent).toHaveLength(1);
  });
  it('tries again after a failure, and leaves out a client that was put aside', async () => {
    await saveNotify(db, a, { on: true }); const x = await createClient(db, a, { name: 'X' }); await mk(db, a, x, 'review'); answer = 500; expect(await notifyStep(db, o())).toBe('failed'); expect((await notifyView(db, a)).error).toContain('500');
    await updateClient(db, a, x, { archived: true }); answer = 200; expect(await notifyStep(db, o())).toBe('nothing'); await updateClient(db, a, x, { archived: false }); expect(await notifyStep(db, o())).toBe('sent'); expect((await notifyView(db, a)).error).toBeNull();
  });
  it('takes a server of the owner, only over https, and belongs to the owner', async () => {
    await expect(saveNotify(db, a, { server: 'http://x.test' })).rejects.toThrow(); await saveNotify(db, a, { on: true, server: 'https://push.example.test/' }); await testNotify(db, a, o()); expect(sent[0].url).toBe('https://push.example.test/');
    await expect(saveNotify(db, a, { from: '20:00', to: '08:00' })).rejects.toThrow(); await expect(saveNotify(db, a, { topic: 'short' })).rejects.toThrow(); delete process.env.RM_LOCAL; await expect(notifyView(db, a)).rejects.toThrow();
  });
  it('is written the way people talk', () => { expect(messageOf(1, 0)).toBe('סרטון אחד מחכה לאישור שלך'); expect(messageOf(3, 1)).toBe('3 סרטונים מחכים לאישור שלך. פרסום אחד מחכה שתעלה אותו'); });
});

describe('the backup', () => {
  let root: string; const env = { ...process.env };
  beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-backup-')); process.env.RM_BACKUP_DIR = path.join(root, 'data', 'backups'); process.env.STORAGE_DIR = path.join(root, 'storage'); fs.mkdirSync(path.join(root, 'storage', 'a'), { recursive: true }); fs.writeFileSync(path.join(root, 'storage', 'a', 'v.mp4'), 'video'); });
  afterEach(() => { process.env.RM_BACKUP_DIR = env.RM_BACKUP_DIR; if (!env.RM_BACKUP_DIR) delete process.env.RM_BACKUP_DIR; if (env.STORAGE_DIR) process.env.STORAGE_DIR = env.STORAGE_DIR; else delete process.env.STORAGE_DIR; fs.rmSync(root, { recursive: true, force: true }); });

  it('is made once a day, keeps only the newest, copies the videos to another folder, and can be brought back', async () => {
    const live = path.join(root, 'data', 'pglite'); fs.mkdirSync(live, { recursive: true }); let h = await createDb(live, { migrate: true }); await ensureSeed(h.db); const a = await testActor(h.db, { name: 'Owner' });
    const x = await createClient(h.db, a, { name: 'לקוח' }); const id = await mk(h.db, a, x, 'review'); const other = path.join(root, 'other drive'); await saveBackup(h.db, a, { keep: 2, folder: other });
    const day = (n: number) => new Date(2026, 11, n, 6, 0); expect((await backupStep(h.db, day(1)))!.error).toBeNull(); expect(await backupStep(h.db, new Date(2026, 11, 1, 20))).toBeNull();
    const first = (await backupView(h.db, a)).files[0].name; expect(fs.readFileSync(path.join(other, 'files', 'a', 'v.mp4'), 'utf8')).toBe('video');
    fs.rmSync(path.join(root, 'storage', 'a', 'v.mp4')); await patchShort(h.db, id, { title: 'אחרי הגיבוי' }); await backupStep(h.db, day(2)); expect(fs.existsSync(path.join(other, 'files', 'a', 'v.mp4'))).toBe(true); // nothing is removed there
    await h.close();
    const run = (...args: string[]) => new Promise<{ code: number; out: string }>((ok) => execFile(process.execPath, ['scripts/rm/restore.mjs', ...args], { env: { ...process.env, PGLITE_DIR: live, PORT: '39117' } }, (e, out, err) => ok({ code: e ? 1 : 0, out: out + err })));
    const bad = path.join(root, 'bad.tar.gz'); fs.writeFileSync(bad, 'nothing'); expect(await run(bad)).toMatchObject({ code: 1, out: expect.stringContaining('nothing was changed') });
    const r = await run(path.join(process.env.RM_BACKUP_DIR!, first)); expect(r.out).toContain('1 videos'); expect(r.code).toBe(0); expect(fs.readdirSync(path.join(root, 'data')).some((f) => f.startsWith('pglite-before-'))).toBe(true);
    h = await createDb(live, { migrate: true }); const [s] = await h.db.select().from(rmShorts).where(eq(rmShorts.id, id)); expect(s.title).not.toBe('אחרי הגיבוי'); expect(s.orgId).toBe(x);
    await backupStep(h.db, day(3)); await backupStep(h.db, day(4)); expect((await backupView(h.db, a)).files).toHaveLength(2); await h.close();
  }, 120_000);
  it('says when the other drive is not there, and keeps the backup on this computer', async () => {
    const t = await testDb(); process.env.STORAGE_DIR = path.join(root, 'storage'); const a = await testActor(t.db); const other = path.join(root, 'usb'); await saveBackup(t.db, a, { folder: other }); fs.rmSync(other, { recursive: true });
    await backupNow(t.db, a); const v = await backupView(t.db, a); expect(v.error).toBe('folder'); expect(v.files).toHaveLength(1);
    await expect(saveBackup(t.db, a, { folder: 'x' })).rejects.toThrow('full path'); await expect(saveBackup(t.db, a, { folder: path.resolve('data') })).rejects.toThrow('same folder'); await t.close();
  }, 60_000);
});
