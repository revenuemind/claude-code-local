/** The free narration: sentences, what is sent to the voice, exact timing, the check by speech recognition, and who may be asked for a voice. A small stand-in program does the talking. */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DB } from '../src/lib/db/client';
import { jobs } from '../src/lib/db/schema';
import { encodeWav } from '../src/lib/audio/synth';
import { timingFromTranscript } from '../src/lib/rm/align';
import { dailyStep, getDaily } from '../src/lib/rm/daily';
import { studioVideos } from '../src/lib/rm/posts';
import { advance, createShort, patchShort } from '../src/lib/rm/service';
import { getSettings, saveSettings, settingsSchema } from '../src/lib/rm/settings';
import { AI_VOICE, checkVoice, forVoice, localServer, narrate, partsOf, sentences, voiceWarnings, withVoiceNote } from '../src/lib/rm/voice';
import { narrationOf, scriptSchema, wordsOf } from '../src/lib/rm/types';
import type { Actor } from '../src/lib/services/context';
import { testActor, testDb } from './helpers';

const script = scriptSchema.parse(JSON.parse(fs.readFileSync(path.join('rm', 'samples', 'voice-agent.json'), 'utf8')));
/** A tone as long as the text, with silence around it. */
const tone = (text: string, rate = 24_000) => { const n = Math.round(rate * (0.3 + text.length * 0.05)); const x = new Float32Array(n + rate); for (let i = 0; i < n; i++) x[i + rate / 2] = Math.sin(i / 9) * 0.5; return encodeWav(x, rate, 1); };

describe('words for the voice', () => {
  it('splits into sentences without breaking numbers, names and short endings', () => {
    expect(sentences('עלה ל-3.5 אחוז. זה הרבה! נכון?')).toEqual(['עלה ל-3.5 אחוז.', 'זה הרבה! נכון?']);
    expect(sentences('בלי נקודה בסוף')).toEqual(['בלי נקודה בסוף']); expect(sentences('')).toEqual([]);
    expect(partsOf(script).map((p) => p.text).join(' ')).toBe(wordsOf(narrationOf(script)).join(' '));
  });
  it('marks Latin words for the English rules and leaves codes and prices alone', () => {
    expect(forVoice('שלחו ב-WhatsApp Business הודעה', 'he')).toBe('שלחו ב-<en>WhatsApp Business</en> הודעה');
    expect(forVoice('מודל GPT-4 עולה 20$ בחודש', 'he')).toBe('מודל GPT-4 עולה 20$ בחודש');
    expect(forVoice('ניסיון </en><he>', 'he')).not.toMatch(/<he>|<\/en><\/en>/); expect(forVoice('Plain <b>', 'en')).toBe('Plain b');
  });
  it('says once that the voice is made by AI, and takes it back', () => {
    const a = withVoiceNote(withVoiceNote(script, 'he', true), 'he', true); expect(a.post.description.split(AI_VOICE.he)).toHaveLength(2);
    expect(withVoiceNote(a, 'he', false).post.description).toBe(script.post.description.trim());
  });
});

describe('the reading', () => {
  let work: string; let server: http.Server; let url: string; let got: Array<Record<string, unknown>>; let status = 200;
  beforeEach(async () => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-voice-test-')); got = []; status = 200;
    server = http.createServer((q, r) => { let b = ''; q.on('data', (x) => { b += x; }); q.on('end', () => { const j = JSON.parse(b); got.push({ path: q.url, ...j }); r.statusCode = status; r.end(status === 200 ? tone(j.input) : 'no engine'); }); });
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok)); url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  });
  afterEach(() => { server.close(); fs.rmSync(work, { recursive: true, force: true }); });
  const set = () => settingsSchema.parse({ voiceEngine: 'server', voiceServer: url, serverVoice: 'קול בדיקה', voiceSpeed: 1.1 });

  it('knows when every word is said, and gives each scene its own time', async () => {
    const r = await narrate(script, { settings: set(), language: 'he', work });
    expect(got).toHaveLength(partsOf(script).length); expect(got[0]).toMatchObject({ path: '/v1/audio/speech', voice: 'קול בדיקה', response_format: 'wav', speed: 1.1, language: 'he' });
    expect(r.words.map((w) => w.text)).toEqual(wordsOf(narrationOf(script)));
    for (let i = 1; i < r.words.length; i++) expect(r.words[i].start).toBeGreaterThanOrEqual(r.words[i - 1].end - 1);
    expect(r.words.at(-1)!.end).toBeLessThanOrEqual(r.durationMs);
    // The half second of silence that the program put around each sentence is gone, and real breaths are in its place.
    const said = partsOf(script).reduce((n, p) => n + 300 + p.text.length * 50, 0); expect(r.durationMs).toBeGreaterThan(said); expect(r.durationMs).toBeLessThan(said + partsOf(script).length * 420 + 200);
    const t = timingFromTranscript(script, r.words, r.durationMs + 650, 'provider'); expect(t.match).toBe(1); expect(t.scenes).toHaveLength(script.scenes.length); expect(t.scenes.every((s) => s.end > s.start)).toBe(true);
  });
  it('says what the voice program answered when it fails, and that it is closed when it is', async () => {
    status = 503; await expect(narrate(script, { settings: set(), language: 'he', work })).rejects.toThrow(/voice: the voice program answered 503 no engine/);
    const s = set(); await new Promise((ok) => server.close(ok)); await expect(narrate(script, { settings: s, language: 'he', work })).rejects.toThrow(/^voice_off/);
  });
  it('sends the text of a video to this computer only', () => {
    expect(localServer('http://127.0.0.1:3900/v1')).not.toBeNull(); expect(localServer('http://localhost:8000/v1')).not.toBeNull();
    for (const bad of ['http://192.168.1.4:3900/v1', 'https://api.example.com/v1', 'http://127.0.0.1.example.com/v1', 'http://user:pw@localhost/v1', 'file:///etc', '']) expect(localServer(bad)).toBeNull();
  });
});

describe('listening to the voice', () => {
  const said = wordsOf(script.scenes[0].narration).map((text, i) => ({ text, start: 200 + i * 400, end: 560 + i * 400 }));
  it('takes the times that were heard and lists a word that was not recognized', () => {
    const k = said.findIndex((w) => /^[\u05d0-\u05ea]{4,}$/.test(w.text)); const heard = said.map((w, i) => ({ text: i === k ? 'בלהבלה' : w.text, start: w.start + 90, end: w.end + 60 }));
    const r = checkVoice(script, said, heard); expect(r.unclear).toEqual([said[k].text]); expect(r.words[k].start).toBe(said[k].start); expect(r.words[k + 1].start).toBe(said[k + 1].start + 90);
    expect(voiceWarnings(['אחרת'], r)[0]).toContain(said[k].text); expect(voiceWarnings(voiceWarnings(['אחרת'], r), null)).toEqual(['אחרת']);
  });
  it('does not trust the times when most of the text was not heard', () => {
    const r = checkVoice(script, said, [{ text: 'משהו', start: 0, end: 100 }]); expect(r.words).toEqual(said); expect(r.match).toBeLessThan(0.5); expect(voiceWarnings([], r)[0]).toContain('לא נשמע ברור');
  });
});

describe('a short with the free voice', () => {
  let db: DB; let close: () => Promise<void>; let a: Actor;
  beforeEach(async () => { ({ db, close } = await testDb()); a = await testActor(db); process.env.RM_VOICE_DIR = '/nowhere'; });
  afterEach(async () => { delete process.env.RM_VOICE_DIR; await close(); });

  it('waits for the voice in the morning instead of making silent videos, and then reads by itself', async () => {
    expect((await getDaily(db, a.orgId)).voiceMode).toBe('auto'); const step = (at: string, voice: boolean) => dailyStep(db, a, { now: Date.parse(at), free: () => 50, voice: () => voice, ask: async () => JSON.stringify({ topics: [{ topic: 'למה לקוחות נוטשים עגלה', hook: '', why: '' }] }) });
    await step('2026-12-26T17:00:00Z', false); expect(await step('2026-12-27T03:01:00Z', false)).toMatchObject({ step: 'stopped', note: 'voice' });
    expect((await step('2026-12-27T03:05:00Z', true))!.step).toBe('stopped'); expect((await step('2026-12-27T03:12:00Z', true))!.step).toBe('make');
  });
  it('asks for no yes and no credits, says when the voice is missing, and marks the post', async () => {
    const s = await createShort(db, a, { kind: 'topic', text: 'נושא לבדיקה', voiceMode: 'auto' }); await patchShort(db, s.id, { status: 'script_review', script });
    expect(await advance(db, a, s.id)).toMatchObject({ status: 'failed', error: expect.stringMatching(/^no_voice/) });
    await saveSettings(db, a, { voiceEngine: 'server', serverVoice: 'x' }); const r = await advance(db, a, s.id); expect(r).toMatchObject({ status: 'building', quotes: [] });
    expect((await db.select().from(jobs).where(eq(jobs.id, r.jobId!)))[0].type).toBe('short.voice');
    await expect(saveSettings(db, a, { voiceServer: 'https://example.com/v1' })).rejects.toThrow(); expect((await getSettings(db, a.orgId)).voiceServer).toContain('127.0.0.1');
    expect(await studioVideos(db, a)).toEqual([]);
  });
});
