/** The short-video studio: script format, timing, captions, the approval flow and the cost gate. No network, no Claude. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { DB } from '../src/lib/db/client';
import { jobs, rmShorts } from '../src/lib/db/schema';
import { Worker } from '../src/lib/jobs/worker';
import { alignWords, timingEstimate, timingFromPauses, timingFromTranscript } from '../src/lib/rm/align';
import { buildCaptions } from '../src/lib/rm/captions';
import { extractJson } from '../src/lib/rm/claude';
import { rich } from '../src/lib/rm/scenes';
import * as svc from '../src/lib/rm/service';
import { saveSettings } from '../src/lib/rm/settings';
import { composeProject } from '../src/lib/rm/template';
import { narrationOf, scriptSchema, type Quote, type Script } from '../src/lib/rm/types';
import { offlineScript, writerPrompt } from '../src/lib/rm/writer';
import { accessKey, enterLocal } from '../src/lib/rm/local';
import { createAsset } from '../src/lib/services/assets';
import { saveCredential } from '../src/lib/services/engines';
import type { Actor } from '../src/lib/services/context';
import { testActor, testDb } from './helpers';

const TEXT = 'לקוח משאיר פרטים באתר והשעון מתחיל לרוץ. אחרי שעה הוא כבר מדבר עם מתחרה. סוכן קולי חוזר אליו תוך דקה אחת. הפגישה נקבעת ביומן שלכם בלי מאמץ. רוצים לראות איך זה עובד? כתבו סוכן בתגובות.';
const script = (): Script => offlineScript(TEXT, 'he');
/** A valid 0.2 second WAV. */
const wav = () => { const n = 3200; const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); return b; };

describe('script and timing', () => {
  it('the offline writer keeps every word of the owner', () => {
    const s = script();
    expect(narrationOf(s).replace(/\s+/g, ' ')).toBe(TEXT);
    expect(s.scenes.length).toBeGreaterThanOrEqual(3);
  });
  it('cuts over-long screen text instead of failing', () => {
    const s = script(); const raw = JSON.parse(JSON.stringify(s)) as Script; raw.scenes[0].heading = 'א'.repeat(90);
    expect(scriptSchema.parse(raw).scenes[0].heading.length).toBeLessThanOrEqual(28);
  });
  it('covers the whole video with no gaps and no overlaps, from every timing source', () => {
    const s = script(); const words = narrationOf(s).split(' ');
    const heard = words.map((text, i) => ({ text, start: 300 + i * 400, end: 300 + i * 400 + 350 })); const total = 300 + words.length * 400 + 650;
    for (const t of [timingEstimate(s), timingFromTranscript(s, heard, total), timingFromPauses(s, [{ start: 200, end: 5000 }, { start: 5600, end: total - 700 }], total)]) {
      expect(t.scenes[0].start).toBe(0); expect(t.scenes.at(-1)!.end).toBe(t.durationMs);
      t.scenes.forEach((x, i) => { if (i) expect(x.start).toBe(t.scenes[i - 1].end); expect(x.words.length).toBe(s.scenes[i].narration.split(/\s+/).length); });
      const caps = buildCaptions(s.scenes, t.scenes);
      expect(caps.flatMap((c) => c.words.map((w) => w.text)).join(' ')).toBe(words.join(' '));
      caps.forEach((c, i) => { expect(c.end).toBeGreaterThan(c.start); if (i) expect(c.start).toBeGreaterThanOrEqual(caps[i - 1].end - 1); });
    }
  });
  it('aligns a recording with small mistakes', () => {
    expect(alignWords('הלקוח מחכה לכם כבר שעה'.split(' '), 'אז הלקוח מחקה לכם שעה'.split(' ')).match).toBeGreaterThan(0.7);
  });
  it('escapes script text before it reaches the page', () => {
    expect(rich('<img src=x onerror=1> 23%')).not.toContain('<img');
  });
  it('reads JSON out of a chatty answer', () => {
    expect(extractJson('הנה:\n```json\n{"a":"}{","b":[1]}\n```\nבהצלחה')).toEqual({ a: '}{', b: [1] });
    expect(() => extractJson('{"a":1')).toThrow();
  });
  it('pins the one audio package that newer versions break', () => {
    // faster-whisper 1.2.1 calls av.open(metadata_errors=...), which PyAV 16 removed.
    const req = fs.readFileSync('rm/python/requirements.txt', 'utf8');
    const av = req.match(/^av==(\d+)\./m); expect(Number(av?.[1])).toBeLessThan(16); expect(Number(av?.[1])).toBeGreaterThanOrEqual(11);
    expect(fs.statSync('rm/samples/speech-test.wav').size).toBeGreaterThan(100_000);
  });
  it('tells the writer what it may not invent', () => {
    const p = writerPrompt({ kind: 'topic', text: 'נושא', language: 'he', seconds: 40, brief: 'סוכנות', codeWord: 'סוכן', images: [] });
    expect(p).toContain('סוכן'); expect(p).toContain('נושא');
  });
  it('writes a self-contained project: no outside address, in a folder with spaces', () => {
    const s = script(); const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rm test ')), 'my project');
    composeProject({ dir, script: s, timing: timingEstimate(s), template: 'tech-story', language: 'he', voice: null, music: null, musicVolume: 0, effects: true });
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    expect(html).not.toMatch(/(src|href)="https?:/); expect(html).toContain('dir="rtl"');
    for (const m of html.matchAll(/(?:src|href)="(assets\/[^"]+)"/g)) expect(fs.existsSync(path.join(dir, m[1])), m[1]).toBe(true);
    fs.rmSync(path.dirname(dir), { recursive: true, force: true });
  });
});

describe('approval flow', () => {
  let db: DB; let close: () => Promise<void>; let a: Actor; let tmp: string;
  beforeAll(async () => {
    process.env.APP_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
    ({ db, close } = await testDb()); a = await testActor(db);
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-export-')); process.env.RM_EXPORT_DIR = path.join(tmp, 'Ready to publish');
  });
  afterAll(async () => { await close(); fs.rmSync(tmp, { recursive: true, force: true }); delete process.env.RM_EXPORT_DIR; });
  const make = (x: Record<string, unknown> = {}) => svc.createShort(db, a, { kind: 'script', text: TEXT, writer: 'offline', ...x });
  const quotes = (s: svc.ShortRow) => s.quotes as unknown as Quote[];
  const audio = () => createAsset(db, { orgId: a.orgId, name: 'v.wav', data: wav(), source: 'upload' });

  it('stops for the recording, then builds', async () => {
    let s = await make(); expect(s.status).toBe('script_review');
    s = await svc.advance(db, a, s.id); expect(s.status).toBe('needs_voice');
    s = await svc.attach(db, a, s.id, { voiceAssetId: (await audio()).id });
    s = await svc.advance(db, a, s.id); expect(s.status).toBe('building');
    await expect(svc.saveScript(db, a, s.id, script())).rejects.toThrow(/current step/);
    s = await svc.cancelShort(db, a, s.id); expect(s.status).toBe('canceled');
    expect((await db.select().from(jobs).where(eq(jobs.id, s.jobId!)))[0].status).toBe('canceled');
  });
  it('drops an old voice only when the spoken words change', async () => {
    let s = await make(); s = await svc.attach(db, a, s.id, { voiceAssetId: (await audio()).id });
    const x = script(); x.scenes[0].heading = 'כותרת אחרת'; s = await svc.saveScript(db, a, s.id, x); expect(s.voiceAssetId).toBeTruthy();
    x.scenes[0].narration += ' ועוד משהו'; s = await svc.saveScript(db, a, s.id, x); expect(s.voiceAssetId).toBeNull();
  });
  it('never orders a paid voice without approving the exact price', async () => {
    let s = await make({ voiceMode: 'elevenlabs' });
    await expect(svc.advance(db, a, s.id)).rejects.toThrow();
    await saveCredential(db, a, { providerId: 'elevenlabs', secrets: { apiKey: 'test-key-not-real' }, label: 'x' }); await saveSettings(db, a, { elevenVoiceId: 'voice1' });
    s = await svc.advance(db, a, s.id); expect(s.status).toBe('needs_cost');
    expect(quotes(s)[0]).toMatchObject({ amount: narrationOf(script()).length, status: 'pending' });
    s = await svc.advance(db, a, s.id); expect(s.status).toBe('needs_cost');
    await expect(svc.decideQuote(db, a, s.id, { kind: 'voice', approve: true, amount: 1 })).rejects.toThrow(/price changed/);
    expect(await db.select().from(jobs).where(eq(jobs.type, 'short.voice'))).toHaveLength(0);
    s = await svc.decideQuote(db, a, s.id, { kind: 'voice', approve: true, amount: quotes(s)[0].amount }); expect(s.status).toBe('building');
    expect(await db.select().from(jobs).where(eq(jobs.type, 'short.voice'))).toHaveLength(1);
    await svc.cancelShort(db, a, s.id);
  });
  it('holds the avatar to the daily credit limit', async () => {
    await saveSettings(db, a, { dailyCredits: 100 });
    const ready = async () => { const s = await make(); await svc.patchShort(db, s.id, { status: 'review', voiceAssetId: (await audio()).id, timing: { durationMs: 24_000 } }); return svc.quoteAvatar(db, a, s.id); };
    const one = await ready(); expect(quotes(one)[0]).toMatchObject({ amount: 60, unit: 'credits' });
    const ok = await svc.decideQuote(db, a, one.id, { kind: 'avatar', approve: true, amount: 60 }); expect(ok.status).toBe('review');
    expect(await svc.creditsToday(db, a.orgId)).toBe(60);
    const two = await ready(); await expect(svc.decideQuote(db, a, two.id, { kind: 'avatar', approve: true, amount: 60 })).rejects.toThrow(/daily credit limit/);
    expect((await svc.decideQuote(db, a, two.id, { kind: 'avatar', approve: false, amount: 60 })).status).toBe('review');
  });
  it('approving copies the files and publishes nothing', async () => {
    let s = await make(); await expect(svc.approveShort(db, a, s.id)).rejects.toThrow();
    const v = await audio(); const x = script(); x.title = 'מה? "קרה" כאן: לקוח/מתחרה'; await svc.patchShort(db, s.id, { status: 'review', videoAssetId: v.id, thumbAssetId: v.id, srt: '1', script: x });
    s = await svc.approveShort(db, a, s.id); expect(s.status).toBe('approved');
    expect(path.basename(s.exportDir!)).not.toMatch(/[<>:"/\\|?*]/); expect(fs.readdirSync(s.exportDir!).sort()).toEqual(['captions.srt', 'cover.jpg', 'post.txt', 'video.mp4']);
    expect((await svc.reopenShort(db, a, s.id)).status).toBe('review');
  });
  it('explains itself when Claude is missing or signed out, and a script can go on without it', async () => {
    const bin = path.join(tmp, 'claude.sh'); fs.writeFileSync(bin, '#!/bin/sh\ncat >/dev/null\necho \'{"type":"result","is_error":true,"result":"Not logged in. Please run /login"}\'\nexit 1\n', { mode: 0o755 }); process.env.CLAUDE_PATH = bin;
    const s = await make({ writer: 'claude' }); expect(s.status).toBe('writing');
    await new Worker(db, { types: ['short.script'] }).drain();
    let r = await svc.getShort(db, a.orgId, s.id); expect(r.status).toBe('failed'); expect(r.error).toMatch(/^claude_signed_out/);
    r = await svc.writeOffline(db, a, s.id); expect(r.status).toBe('script_review'); delete process.env.CLAUDE_PATH;
  });
  it('picks work up after a restart, but never a paid reading', async () => {
    const s1 = await make({ voiceMode: 'none' }); const b = await svc.advance(db, a, s1.id); await db.update(jobs).set({ status: 'running' }).where(eq(jobs.id, b.jobId!));
    const s2 = await make({ voiceMode: 'elevenlabs' }); const q = await svc.advance(db, a, s2.id); const p = await svc.decideQuote(db, a, s2.id, { kind: 'voice', approve: true, amount: quotes(q)[0].amount }); await db.update(jobs).set({ status: 'running' }).where(eq(jobs.id, p.jobId!));
    expect(await svc.recoverShorts(db)).toBe(1);
    expect((await db.select().from(jobs).where(eq(jobs.id, b.jobId!)))[0].status).toBe('queued');
    expect((await svc.getShort(db, a.orgId, s2.id)).status).toBe('failed');
    await db.update(rmShorts).set({ status: 'canceled' });
  });
  it('keeps workspaces apart', async () => {
    const s = await make(); const other = await testActor(db);
    await expect(svc.getShort(db, other.orgId, s.id)).rejects.toThrow(/not found/i); expect(await svc.listShorts(db, other)).toHaveLength(0);
  });
  it('opens the local copy only with its own key', async () => {
    process.env.RM_ACCESS_KEY_FILE = path.join(tmp, 'key.txt');
    await expect(enterLocal(db, accessKey(), {})).rejects.toThrow(/not found/i);
    process.env.RM_LOCAL = '1';
    await expect(enterLocal(db, 'guess', {})).rejects.toThrow(/key/); expect(await enterLocal(db, accessKey(), {})).toHaveLength(43);
    delete process.env.RM_LOCAL; delete process.env.RM_ACCESS_KEY_FILE;
  });
});
