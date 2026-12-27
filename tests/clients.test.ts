/** Clients: a look of their own, nothing passes between them, and what was there before stays. No network, no Claude. */
import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DB } from '../src/lib/db/client';
import { appSettings, rmShorts } from '../src/lib/db/schema';
import { archivedOrgs, clientLogo, clientsView, createClient, getLook, ownerActors, updateClient, videoLook } from '../src/lib/rm/clients';
import { getDaily } from '../src/lib/rm/daily';
import { contrast, paint, paintPage, shade } from '../src/lib/rm/look';
import { getPublishSettings } from '../src/lib/rm/publish-settings';
import { getSettings } from '../src/lib/rm/settings';
import { createShort, listShorts } from '../src/lib/rm/service';
import { createAssetFromFile } from '../src/lib/services/assets';
import type { Actor } from '../src/lib/services/context';
import { testActor, testDb } from './helpers';

describe('the colors of a client', () => {
  const looks = [{ primary: '#15803d', accent: '#f59e0b' }, { primary: '#dc2626', accent: null }, { primary: '#111827', accent: '#fde047' }, { primary: '#fde047', accent: '#0ea5e9' }];
  it('moves the brand colors and leaves the rest as it was', () => {
    for (const l of looks) { expect(paint('#6366f1', l)).not.toBe('#6366f1'); for (const keep of ['#ffffff', '#000000', '#16a34a', '#dc2626']) expect(paint(keep, l).toLowerCase()).toBe(keep); }
    expect(paint('color:#6366f1;background:rgba(99,102,241,.5)', null)).toBe('color:#6366f1;background:rgba(99,102,241,.5)');
  });
  it('keeps every text as readable as it was, also with a very light or dark brand color', () => {
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
    for (const l of looks) for (const [a, b] of [['#312e81', '#e0e7ff'], ['#ffffff', '#1e1b4b'], ['#4338ca', '#ffffff'], ['#a5b4fc', '#0b0c1e']]) { const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`; const before = contrast(a, b); const after = contrast(hex(shade(rgb(a), l)), hex(shade(rgb(b), l))); expect(after).toBeGreaterThan(before * 0.9); expect(after).toBeGreaterThan(4.5); }
  });
  it('never changes what is written in the video', () => {
    const page = '<style>.a{color:#6366f1}</style><p style="color:#6366f1">הצבע שלנו הוא #6366f1</p><script>const t="#6366f1"</script>'; const out = paintPage(page, looks[0]);
    expect(out).toContain('הצבע שלנו הוא #6366f1'); expect(out).not.toContain('.a{color:#6366f1}'); expect(out).not.toContain('style="color:#6366f1"');
  });
});

describe('clients', () => {
  let db: DB; let close: () => Promise<void>; let dir: string; let a: Actor;
  const as = (orgId: string): Actor => ({ ...a, orgId });
  const picture = async (org = a.orgId) => { const f = path.join(dir, 'l.png'); await sharp({ create: { width: 300, height: 80, channels: 4, background: '#15803d' } }).png().toFile(f); return createAssetFromFile(db, { orgId: org, createdBy: a.userId, name: 'logo.png', filePath: f, mimeType: 'image/png', kind: 'image', source: 'upload' }); };
  beforeEach(async () => { ({ db, close, dir } = await testDb()); a = await testActor(db, { name: 'Owner' }); });
  afterEach(() => close());

  it('leaves the owner\'s own videos exactly as they were until a look is chosen', async () => {
    expect(await videoLook(db, a.orgId, async () => 'x')).toBeNull(); const [me] = await clientsView(db, a); expect(me).toMatchObject({ main: true, current: true, daily: true, live: false, hasLogo: false });
  });
  it('gives a client a workspace with its own name, colors, business text and logo', async () => {
    await db.insert(appSettings).values({ key: 'rm.settings', scope: a.orgId, value: { brief: 'העסק שלי', codeWord: 'סרטון', voiceEngine: 'blue', elevenVoiceId: 'private' } });
    const logo = await picture(); const id = await createClient(db, a, { name: 'מאפיית השכונה', about: 'לחם טרי', codeWord: 'לחם', primary: '#15803d', accent: '#f59e0b', logoAssetId: logo.id });
    const s = await getSettings(db, id); expect(s).toMatchObject({ brief: 'לחם טרי', codeWord: 'לחם' }); expect(JSON.stringify((await db.select().from(appSettings).where(eq(appSettings.scope, id))))).not.toMatch(/העסק שלי|private/);
    const own = await clientLogo(db, a, id); expect(own.orgId).toBe(id); expect(own.id).not.toBe(logo.id);
    expect(await videoLook(db, id, async (x) => `/${x}`)).toEqual({ name: 'מאפיית השכונה', logo: `/${own.id}`, primary: '#15803d', accent: '#f59e0b' });
    expect((await getDaily(db, id)).on).toBe(false); expect((await getPublishSettings(db, id)).live).toBe(false); expect((await getDaily(db, a.orgId)).on).toBe(true);
    await expect(createClient(db, a, { name: 'מאפיית השכונה ' })).rejects.toThrow('already');
  });
  it('shows a client only what is its own', async () => {
    const x = await createClient(db, a, { name: 'X' }); const y = await createClient(db, a, { name: 'Y' });
    const mk = (o: string) => createShort(db, as(o), { kind: 'topic', text: `נושא של ${o}`, voiceMode: 'none', seconds: 30 } as never);
    await mk(x); await mk(x); await mk(y);
    expect((await listShorts(db, as(x))).length).toBe(2); expect((await listShorts(db, as(y))).length).toBe(1); expect((await listShorts(db, a)).length).toBe(0);
    const v = await clientsView(db, a); expect(v[0].main).toBe(true); expect(v.find((c) => c.id === x)).toMatchObject({ working: 2, waiting: 0 }); expect(v.find((c) => c.id === y)).toMatchObject({ working: 1 });
    expect((await ownerActors(db)).map((o) => o.orgId)).toEqual([a.orgId, x, y]);
  });
  it('is closed to somebody else', async () => {
    const x = await createClient(db, a, { name: 'X' }); const b = await testActor(db); expect((await clientsView(db, b)).map((c) => c.id)).toEqual([b.orgId]);
    await expect(updateClient(db, b, x, { name: 'Z' })).rejects.toThrow(); await expect(clientLogo(db, b, x)).rejects.toThrow();
  });
  it('changes one thing at a time, and takes only a picture as a logo', async () => {
    const x = await createClient(db, a, { name: 'X', about: 'טקסט', primary: '#15803d' }); await updateClient(db, a, x, { accent: '#f59e0b' }); await updateClient(db, a, x, { name: 'X חדש' });
    expect(await getLook(db, x)).toMatchObject({ client: true, primary: '#15803d', accent: '#f59e0b' }); expect((await getSettings(db, x)).brief).toBe('טקסט'); expect((await clientsView(db, a)).find((c) => c.id === x)!.name).toBe('X חדש');
    const f = path.join(dir, 't.txt'); fs.writeFileSync(f, 'x'); const doc = await createAssetFromFile(db, { orgId: a.orgId, createdBy: a.userId, name: 't.txt', filePath: f, mimeType: 'text/plain', kind: 'document' as never, source: 'upload' });
    await expect(updateClient(db, a, x, { logoAssetId: doc.id })).rejects.toThrow('picture'); await expect(updateClient(db, a, x, { primary: 'red' })).rejects.toThrow();
  });
  it('puts a client aside without deleting anything, and stops its videos and posting', async () => {
    const x = await createClient(db, a, { name: 'X' }); await db.insert(appSettings).values({ key: 'rm.publish', scope: x, value: { live: true } }); await db.update(appSettings).set({ value: { on: true } }).where(eq(appSettings.key, 'rm.daily'));
    await createShort(db, as(x), { kind: 'topic', text: 'נושא', voiceMode: 'none', seconds: 30 } as never); await updateClient(db, a, x, { archived: true });
    expect((await getDaily(db, x)).on).toBe(false); expect((await getPublishSettings(db, x)).live).toBe(false); expect(await archivedOrgs(db, [a.orgId, x])).toEqual(new Set([x])); expect(await db.select().from(rmShorts).where(eq(rmShorts.orgId, x))).toHaveLength(1);
    await updateClient(db, a, x, { archived: false }); expect((await archivedOrgs(db, [x])).size).toBe(0); expect((await getDaily(db, x)).on).toBe(false); // comes back quiet
    await expect(updateClient(db, a, a.orgId, { archived: true })).rejects.toThrow('stays');
  });
});
