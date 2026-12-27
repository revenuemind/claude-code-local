/** The numbers screen: empty and honest at first, then a video that the owner posted by hand and the number typed for it. Phone and computer, dark and light. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';

for (const [name, size, theme] of [['computer', { width: 1366, height: 900 }, 'dark'], ['phone', { width: 390, height: 844 }, 'light']] as const) {
  test(`views, ${name}, ${theme}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: size, baseURL, locale: 'he-IL' }); const page = await context.newPage(); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
    await context.addCookies([{ name: 'rm_theme', value: theme, url: baseURL! }]);
    await page.goto('/register'); await page.fill('input[autocomplete=name]', 'Views User'); await page.fill('input[type=email]', `views${Date.now()}${theme}@example.test`); await page.fill('input[type=password]', 'correct horse battery');
    await page.click('button[type=submit]'); await page.waitForURL('**/shorts');
    await page.locator(`${name === 'phone' ? 'nav[aria-label=Quick]' : 'aside nav'} a[href="/views"]`).first().click(); await page.waitForURL('**/views');
    await expect(page.getByTestId('views-empty')).toBeVisible(); await expect(page.getByTestId('total')).toHaveCount(0);

    const file = path.join(os.tmpdir(), `views-${process.pid}-${theme}.mp4`); execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=540x960:d=4', '-pix_fmt', 'yuv420p', file]);
    const asset = await (await page.request.post('/api/assets', { multipart: { file: { name: 'v.mp4', mimeType: 'video/mp4', buffer: fs.readFileSync(file) } } })).json(); fs.rmSync(file);
    const video = (await (await page.request.post('/api/posts/video', { data: { assetId: asset.asset.id } })).json()).video;
    const made = await (await page.request.post('/api/posts', { data: { schedule: true, posts: [{ videoAssetId: video.videoAssetId, thumbAssetId: video.thumbAssetId, title: 'סרטון שעלה', caption: 'טקסט', scheduledAt: new Date(Date.now() + 2500).toISOString(), targets: [{ network: 'tiktok' }] }] } })).json(); const post = made.posts[0];
    // Its hour comes, and it waits for the owner to post it. Only what really went out is counted.
    await expect.poll(async () => (await (await page.request.get('/api/posts')).json()).posts.find((p: { id: string }) => p.id === post.id)?.targets[0].status, { timeout: 40_000 }).toBe('ready');
    await page.reload(); await expect(page.getByTestId('views-empty')).toBeVisible();
    expect((await page.request.post(`/api/posts/${post.id}/posted`, { data: { targetId: post.targets[0].id } })).ok()).toBe(true);

    await page.reload(); const row = page.getByTestId('views-row'); await expect(row).toHaveCount(1); await expect(page.getByTestId('total')).not.toContainText(/\d/);
    await row.locator('form input').fill('1,250'); await row.locator('form button').click(); await expect(page.getByTestId('total')).toHaveText('1,250');
    await page.reload(); await expect(page.getByTestId('total')).toHaveText('1,250');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); expect(errors).toEqual([]);
    await context.close();
  });
}
