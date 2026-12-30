/** The style with depth, the new kinds of scenes, and the gift at the end. No network, no cost. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DB } from '../src/lib/db/client';
import { rmShorts } from '../src/lib/db/schema';
import { timingEstimate } from '../src/lib/rm/align';
import { giftsSchema, pickGift, withGift, type Gift } from '../src/lib/rm/gifts';
import { composeSlides } from '../src/lib/rm/kit';
import { toneOf } from '../src/lib/rm/scenes';
import * as svc from '../src/lib/rm/service';
import { getSettings, saveSettings } from '../src/lib/rm/settings';
import { composeProject } from '../src/lib/rm/template';
import { scriptSchema, styleOf, TEMPLATES, templateFor, type Script } from '../src/lib/rm/types';
import { offlineScript, writerPrompt } from '../src/lib/rm/writer';
import type { Actor } from '../src/lib/services/context';
import { testActor, testDb } from './helpers';

const guide: Gift = { id: 'g1', title: 'מדריך אוטומציות', word: 'מדריך', items: ['איך מתחילים', 'טבלה לחישוב'], line: 'ונשלח אליכם בהודעה' };
const prompts: Gift = { id: 'g2', title: 'עשרה פרומפטים', word: 'פרומפט', items: [], line: '' };
const TEXT = 'הטלפון מצלצל ואתם באמצע עבודה. הלקוח מתקשר למישהו אחר. סוכן קולי עונה במקומכם. והכנו לכם מתנה. כתבו מדריך בתגובות.';

const all = (): Script => scriptSchema.parse({
  title: 'בדיקה', category: 'בדיקה', post: { title: 'בדיקה' }, scenes: [
    { heading: 'נאסף', narration: 'כל הלידים נכנסים לבד למקום אחד.', visual: { type: 'swarm', mode: 'gather', icon: 'database', count: 30, label: 'לידים בשבוע', tone: 'good', cue: 'לבד' } },
    { heading: 'נחסם', narration: 'ומי שניסה לפרוץ נחסם מיד.', visual: { type: 'stream', from: { icon: 'bot', label: 'תוקף' }, to: { icon: 'shield-check', label: 'Hugging Face' }, tone: 'bad', block: 'נחסם', cue: 'נחסם' } },
    { heading: 'הודעות', narration: 'ההודעות לא מפסיקות להגיע אליכם.', visual: { type: 'feed', title: 'חדש', items: [{ text: 'כמה זה עולה?', tone: 'accent' }, { text: '"<b>"', tone: 'bad' }], total: 1200, label: 'הודעות' } },
    { heading: 'מתנה', narration: 'הכנו מדריך קצר. כתבו מדריך בתגובות.', visual: { type: 'gift', title: guide.title, word: guide.word, items: guide.items, line: guide.line } },
  ],
});
const compose = (template: (typeof TEMPLATES)[number], look?: { primary: string }) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rm depth ')); const dir = path.join(root, 'project'); const s = all();
  const r = composeProject({ dir, script: s, timing: timingEstimate(s), template, language: 'he', look });
  const out = { html: fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), files: fs.readdirSync(path.join(dir, 'assets')), captions: r.captions }; fs.rmSync(root, { recursive: true, force: true }); return out;
};

describe('two styles', () => {
  it('names every template by its style and its presenter', () => {
    expect(TEMPLATES.map((t) => templateFor(styleOf(t), t.endsWith('-avatar')))).toEqual([...TEMPLATES]);
  });
  it('the style with depth marks every spoken word at its own time', () => {
    const { html, files, captions } = compose('depth-story'); expect(files).toContain('depth.js'); expect(html).toContain('id="world"');
    const times = [...html.matchAll(/class="w(?: hl)?" data-t="([\d.]+)"/g)].map((m) => Number(m[1])); expect(times.length).toBe(captions.flatMap((c) => c.words).length); times.forEach((t, i) => { if (i) expect(t).toBeGreaterThan(times[i - 1]); });
  });
  it('two scenes meet for a moment, on tracks of their own', () => {
    const { html } = compose('depth-story'); const s = [...html.matchAll(/id="s(\d)" data-start="([\d.]+)" data-duration="([\d.]+)" data-track-index="(\d+)"/g)].map((m) => m.slice(1).map(Number));
    expect(s).toHaveLength(4); s.slice(1).forEach(([, a], i) => { expect(s[i][1] + s[i][2] - a).toBeCloseTo(0.3, 2); expect(s[i][3]).not.toBe(s[i + 1][3]); });
  });
  it('leaves the classic style without any of it, and draws the new scenes there too', () => {
    const { html, files } = compose('tech-story'); expect(files).not.toContain('depth.js'); expect(html).not.toMatch(/id="world"|class="hb"|assets\/depth/);
    for (const k of ['swarm', 'stream', 'feed']) expect(html).toContain(`data-fx="${k}"`); expect(html).not.toContain('<b>"'); expect(html).toContain('class="ask"');
  });
  it('takes the colors of a client and keeps green and red', () => {
    const { html } = compose('depth-story', { primary: '#15803d' }); expect(html).not.toContain('#6366f1'); expect(html).toContain('#34d399');
  });
  it('the space follows what the scene says', () => { expect(all().scenes.map((s) => toneOf(s.visual))).toEqual(['good', 'good', 'neutral', 'accent']); });
  it('carousel pictures are made of the new scenes as well', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rm slides ')); const dir = path.join(root, 'p'); expect(composeSlides({ dir, script: all(), language: 'he' }).times).toHaveLength(4); expect(fs.readFileSync(path.join(dir, 'index.html'), 'utf8')).toContain('class="book"'); fs.rmSync(root, { recursive: true, force: true });
  });
});

describe('gifts', () => {
  let db: DB; let close: () => Promise<void>; let a: Actor;
  beforeAll(async () => { process.env.APP_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64'); ({ db, close } = await testDb()); a = await testActor(db); });
  afterAll(() => close());
  const make = (x: Record<string, unknown> = {}) => svc.createShort(db, a, { kind: 'script', text: TEXT, writer: 'offline', ...x });
  const giftOf = (s: svc.ShortRow) => (s.gift as unknown as Gift | null)?.id ?? null;

  it('needs a name and one word', () => {
    expect(giftsSchema.safeParse([{ ...guide, word: 'שתי מילים' }]).success).toBe(false); expect(giftsSchema.safeParse([{ ...guide, title: '' }]).success).toBe(false); expect(giftsSchema.safeParse([guide, guide]).success).toBe(false);
  });
  it('without gifts nothing changes', async () => { const s = await make(); expect(giftOf(s)).toBeNull(); expect(s.template).toBe('tech-story'); });
  it('takes turns, keeps a choice, and can be left out', async () => {
    await saveSettings(db, a, { gifts: [guide, prompts], style: 'depth' }); expect((await getSettings(db, a.orgId)).codeWord).toBe('סוכן');
    const first = giftOf(await make()); const second = giftOf(await make()); expect(new Set([first, second])).toEqual(new Set(['g1', 'g2'])); expect(giftOf(await make())).toBe(first);
    expect(giftOf(await make({ giftId: 'g2' }))).toBe('g2'); const none = await make({ giftId: null, style: 'classic' }); expect(giftOf(none)).toBeNull(); expect(none.template).toBe('tech-story');
    expect((await make()).template).toBe('depth-story');
  });
  it('the finished script shows the gift as the owner wrote it, and a later change in the list does not touch it', async () => {
    const s = await make({ giftId: 'g1' }); const last = (s.script as unknown as Script).scenes.at(-1)!; expect(last.visual).toMatchObject({ type: 'gift', word: 'מדריך', items: guide.items, title: guide.title });
    await saveSettings(db, a, { gifts: [{ ...guide, word: 'אחר' }] }); expect(((await db.select().from(rmShorts).where(eq(rmShorts.id, s.id)))[0].gift as unknown as Gift).word).toBe('מדריך');
  });
  it('never puts a gift on words that do not ask for it', () => {
    const s = offlineScript('משפט ראשון כאן. משפט שני כאן. דברו איתנו.', 'he'); expect(withGift(s, guide).scenes.at(-1)!.visual.type).toBe('cta');
  });
  it('the writer gets the gift instead of the code word', () => {
    const i = { kind: 'topic' as const, text: 'נושא', language: 'he' as const, seconds: 40, brief: '', codeWord: 'סוכן', images: [] };
    expect(writerPrompt({ ...i, gift: guide })).toContain('the viewers get a gift, "מדריך אוטומציות" (איך מתחילים, טבלה לחישוב)'); expect(writerPrompt({ ...i, gift: guide })).not.toContain('write the word "סוכן"'); expect(writerPrompt(i)).toContain('write the word "סוכן"');
  });
  it('an unknown gift is no gift', async () => expect(await pickGift(db, a.orgId, [guide], 'nope')).toBeNull());
  it('changes the style of a video, with and without a presenter', async () => {
    let s = await make({ style: 'classic' }); s = await svc.attach(db, a, s.id, { style: 'depth' }); expect(s.template).toBe('depth-story'); s = await svc.attach(db, a, s.id, { style: 'classic' }); expect(s.template).toBe('tech-story');
    await db.update(rmShorts).set({ template: 'depth-avatar', presenterAssetId: 'x' }).where(eq(rmShorts.id, s.id)); s = await svc.attach(db, a, s.id, { presenterAssetId: null }); expect(s.template).toBe('depth-story');
  });
});
