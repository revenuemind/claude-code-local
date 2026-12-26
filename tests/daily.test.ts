/** The daily run: when it starts, where topics come from, one at a time, limits, a sleeping computer, and what the owner turned down. No network, no Claude. */
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DB } from '../src/lib/db/client';
import { jobs, rmShorts } from '../src/lib/db/schema';
import { ClaudeError } from '../src/lib/rm/claude';
import { addIdeas, dailyStep, dailyView, getDaily, getIdeas, runNow, same, saveDaily, stopNow, topicPrompt, turnDown } from '../src/lib/rm/daily';
import { getShort, patchShort } from '../src/lib/rm/service';
import type { Actor } from '../src/lib/services/context';
import { testActor, testDb } from './helpers';

// Sunday 27 December 2026, 05:00 in Israel is 03:00 UTC.
const T = (s: string) => Date.parse(s);
const topics = (...t: string[]) => async () => JSON.stringify({ topics: t.map((x) => ({ topic: x, hook: 'פתיחה', why: 'כי השבוע' })) });
const SUBJECTS = ['למה לקוחות נוטשים עגלה באתר הזמנות', 'חמש שאלות לפני שבוחרים מערכת ניהול', 'טעות אחת בהודעת וואטסאפ ראשונה', 'איך מודדים כמה עולה ליד חדש', 'מה קורה כשטלפון מצלצל בצהריים'];

describe('daily videos', () => {
  let db: DB; let close: () => Promise<void>; let a: Actor; let asked: string[];
  const ask = (n = 5) => async (p: string) => { asked.push(p); return topics(...SUBJECTS.slice(0, n))(); };
  const step = (at: string, more: object = {}) => dailyStep(db, a, { now: T(at), ask: ask(), free: () => 50, voice: () => true, ...more });
  const all = () => db.select().from(rmShorts).where(eq(rmShorts.orgId, a.orgId));
  const finish = async (id: string, status = 'review', error: string | null = null) => patchShort(db, id, { status, error, stage: null });
  beforeEach(async () => { ({ db, close } = await testDb()); a = await testActor(db); asked = []; });
  afterEach(() => close());

  it('does not start on the evening it was installed, and starts the next morning', async () => {
    expect((await step('2026-12-26T17:00:00Z'))!.step).toBe('done'); expect(asked).toHaveLength(0);
    expect((await step('2026-12-27T02:59:00Z'))!.day).toBe('2026-12-26');
    expect((await step('2026-12-27T03:00:30Z'))!.step).toBe('make'); expect(asked).toHaveLength(1);
  });
  it('makes one video at a time until the number is reached', async () => {
    await step('2026-12-26T17:00:00Z'); await step('2026-12-27T03:01:00Z');
    await step('2026-12-27T03:02:00Z'); expect(await all()).toHaveLength(1);
    await step('2026-12-27T03:03:00Z'); expect(await all()).toHaveLength(1); // the first is still being written
    for (let i = 1; i <= 3; i++) { const rows = await all(); expect(rows).toHaveLength(i); await finish(rows.find((r) => r.status === 'writing')!.id, i === 2 ? 'failed' : 'review', i === 2 ? 'qa: x' : null); await step(`2026-12-27T03:1${i}:00Z`); }
    const s = await step('2026-12-27T03:20:00Z'); expect(s!.step).toBe('done'); expect(await all()).toHaveLength(3);
    await step('2026-12-27T09:00:00Z'); expect(await all()).toHaveLength(3); // once a day
    const [row] = await all(); expect(row).toMatchObject({ voiceMode: 'auto', seconds: 40, inputKind: 'topic', daily: { day: '2026-12-27', own: false } }); expect(row.inputText).toContain('פתיחה');
    expect((await db.select().from(jobs)).every((j) => j.priority < 2)).toBe(true); // the owner's own work goes first
  });
  it('uses the topics of the owner first, in order, and drops them once used', async () => {
    await addIdeas(db, a, '1. המבצע של חנוכה\n- איך עובד סוכן קולי\n\nהמבצע של חנוכה'); expect((await getIdeas(db, a.orgId)).map((i) => i.text)).toEqual(['המבצע של חנוכה', 'איך עובד סוכן קולי']);
    await step('2026-12-26T17:00:00Z'); const s = await step('2026-12-27T03:01:00Z'); expect(s!.queue.map((q) => q.own)).toEqual([true, true, false]); expect(asked[0]).toContain('Choose 1 topics');
    await step('2026-12-27T03:02:00Z'); expect((await getIdeas(db, a.orgId)).map((i) => i.text)).toEqual(['איך עובד סוכן קולי']);
  });
  it('catches up when the computer was off in the morning, but not in the night after', async () => {
    await step('2026-12-26T17:00:00Z'); expect((await step('2026-12-27T19:30:00Z'))!.step).toBe('done'); expect((await step('2026-12-28T10:00:00Z'))!.step).toBe('make');
  });
  it('rests on the days that are off and when it is switched off', async () => {
    await step('2026-12-26T17:00:00Z'); expect((await step('2027-01-02T08:00:00Z'))!.step).toBe('done'); // Saturday
    await saveDaily(db, a, { on: false }); expect((await step('2026-12-28T08:00:00Z'))!.step).toBe('done'); expect(asked).toHaveLength(0);
    expect((await getDaily(db, a.orgId)).count).toBe(3);
  });
  it('waits an hour when the limit of the plan is reached, and goes on with the same video', async () => {
    await step('2026-12-26T17:00:00Z'); await step('2026-12-27T03:01:00Z'); await step('2026-12-27T03:02:00Z'); const [r] = await all();
    await finish(r.id, 'failed', 'claude_limit: usage limit reached'); let s = await step('2026-12-27T03:05:00Z'); expect(s).toMatchObject({ step: 'stopped', note: 'claude_limit' });
    expect((await step('2026-12-27T03:50:00Z'))!.step).toBe('stopped');
    s = await step('2026-12-27T04:06:00Z'); expect(s!.step).toBe('make'); expect((await getShort(db, a.orgId, r.id)).status).toBe('writing'); expect(await all()).toHaveLength(1);
  });
  it('tries a signed-out Claude once more and then waits for the owner', async () => {
    const out = { ask: async () => { asked.push('x'); throw new ClaudeError('signed_out', 'log in'); } };
    await step('2026-12-26T17:00:00Z', out); expect(await step('2026-12-27T03:01:00Z', out)).toMatchObject({ step: 'stopped', note: 'claude_signed_out' });
    await step('2026-12-27T04:02:00Z', out); await step('2026-12-27T08:00:00Z', out); await step('2026-12-27T12:00:00Z', out); expect(asked).toHaveLength(2);
    expect((await step('2026-12-28T03:01:00Z'))!.step).toBe('make'); // a new day starts clean
  });
  it('does not pile videos on videos that nobody looked at, and stops when the disk is full', async () => {
    await step('2026-12-26T17:00:00Z');
    for (let d = 27; d <= 30; d++) { for (let i = 0; i < 9; i++) { await dailyStep(db, a, { now: T(`2026-12-${d}T03:0${i}:00Z`), ask: topics(...[1, 2, 3].map((n) => `סרטון ${'אבגדהוזחטי'[n]}${'כלמנסעפצקר'[d - 27]} נושא${d}${n} שונה${d}${n} לגמרי${d}${n}`)), free: () => 50, voice: () => true }); for (const r of await all()) if (r.status === 'writing') await finish(r.id); } }
    expect(await all()).toHaveLength(6); expect((await dailyView(db, a, T('2026-12-30T08:00:00Z'))).run!.note).toBe('enough');
    for (const r of await all()) await turnDown(db, a, r.id, 'boring');
    expect(await step('2026-12-31T03:01:00Z', { free: () => 0.4 })).toMatchObject({ step: 'stopped', note: 'disk' }); expect((await step('2026-12-31T04:02:00Z'))!.step).toBe('make');
  });
  it('learns from what was turned down and never repeats a topic', async () => {
    await step('2026-12-26T17:00:00Z'); await step('2026-12-27T03:01:00Z'); await step('2026-12-27T03:02:00Z'); const [r] = await all(); await turnDown(db, a, r.id, 'said');
    expect((await getShort(db, a.orgId, r.id))).toMatchObject({ status: 'canceled', daily: { no: 'said', day: '2026-12-27' } });
    await stopNow(db, a); const s = await step('2026-12-28T03:01:00Z', { ask: async (p: string) => { asked.push(p); return topics(SUBJECTS[0], 'נושא חדש לגמרי על פגישות ביומן')(); } });
    expect(asked.at(-1)).toContain(`${SUBJECTS[0]} (already said)`); expect(s!.queue.map((q) => q.topic)).toEqual(['נושא חדש לגמרי על פגישות ביומן']);
    expect(same('למה לקוחות נוטשים עגלה באתר', 'לקוחות נוטשים עגלה באתר? זו הסיבה')).toBe(true); expect(same(SUBJECTS[0], SUBJECTS[1])).toBe(false);
  });
  it('runs on a press, also when the daily run is off, and stops on a press', async () => {
    await saveDaily(db, a, { on: false, count: 1 }); await runNow(db, a); expect((await step('2026-12-26T17:00:00Z'))!.step).toBe('make'); await step('2026-12-26T17:01:00Z'); expect(await all()).toHaveLength(1);
    await stopNow(db, a); expect((await step('2026-12-26T17:02:00Z'))!.step).toBe('done');
  });
  it('asks for Hebrew topics without invented numbers, and keeps workspaces apart', async () => {
    expect(topicPrompt(3, { brief: 'x', today: '2026-12-27', past: [], liked: [], no: [] })).toMatch(/Never invent a statistic[\s\S]*Hebrew/);
    await runNow(db, a); await step('2026-12-26T17:00:00Z'); await step('2026-12-26T17:01:00Z'); const [r] = await all();
    const b = await testActor(db); await expect(turnDown(db, b, r.id, 'said')).rejects.toThrow(/not found/i); expect((await dailyView(db, b)).rows).toEqual([]);
  });
});
