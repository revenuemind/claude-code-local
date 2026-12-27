/** Clients: a new client with a logo gets its colors from it, its place stays separate, and it can be put aside and brought back. Phone and computer, dark and light. */
import { test, expect } from '@playwright/test';
import sharp from 'sharp';

for (const [name, size, theme] of [['computer', { width: 1366, height: 900 }, 'dark'], ['phone', { width: 390, height: 844 }, 'light']] as const) {
  test(`clients, ${name}, ${theme}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: size, baseURL, locale: 'he-IL' }); const page = await context.newPage(); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
    await context.addCookies([{ name: 'rm_theme', value: theme, url: baseURL! }]);
    await page.goto('/register'); await page.fill('input[autocomplete=name]', 'Clients User'); await page.fill('input[type=email]', `clients${Date.now()}${theme}@example.test`); await page.fill('input[type=password]', 'correct horse battery');
    await page.click('button[type=submit]'); await page.waitForURL('**/shorts'); await page.goto('/clients'); await expect(page.getByTestId('client')).toHaveCount(1);

    await page.getByRole('button', { name: 'לקוח חדש' }).click(); const form = page.getByRole('dialog'); await form.getByLabel('שם העסק').fill('מאפיית השכונה');
    const logo = await sharp({ create: { width: 400, height: 160, channels: 4, background: '#b91c1c' } }).composite([{ input: await sharp({ create: { width: 120, height: 160, channels: 4, background: '#0ea5e9' } }).png().toBuffer(), left: 280, top: 0 }]).png().toBuffer();
    await form.locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: logo }); await expect(form.locator('input[type=color]').first()).toHaveValue(/^#b[0-9a-f]1[0-9a-f]1[0-9a-f]$/); await expect(form.locator('input[type=color]').nth(1)).not.toHaveValue('#22d3ee');
    await form.getByLabel('על העסק').fill('לחם טרי כל בוקר'); await form.getByRole('button', { name: 'ליצור לקוח' }).click(); await expect(page.getByTestId('client')).toHaveCount(2); await expect(form).toHaveCount(0);

    // Its place is empty and its own: other settings, no videos, daily videos off, and the name is always in sight.
    await page.getByTestId('client').filter({ hasText: 'מאפיית השכונה' }).getByRole('button', { name: 'לעבור ללקוח' }).click(); await page.waitForURL('**/shorts');
    await expect(name === 'phone' ? page.locator('header a[href="/clients"]') : page.getByTestId('workspace').first().locator('option:checked')).toHaveText('מאפיית השכונה');
    await page.goto('/shorts/settings'); await expect(page.locator('textarea').first()).toHaveValue('לחם טרי כל בוקר'); expect((await (await page.request.get('/api/daily')).json()).settings.on).toBe(false);

    await page.goto('/clients'); const card = page.getByTestId('client').filter({ hasText: 'מאפיית השכונה' }); await expect(card).toContainText('עובדים עליו עכשיו'); await page.getByTestId('client').first().getByRole('button', { name: 'לעבור ללקוח' }).click(); await page.waitForURL('**/shorts');
    await page.goto('/clients'); await card.getByRole('button', { name: 'לערוך' }).click(); await form.getByRole('button', { name: 'להעביר לארכיון' }).click(); await expect(page.getByTestId('client')).toHaveCount(1); await page.getByRole('button', { name: 'להחזיר מהארכיון' }).click(); await expect(page.getByTestId('client')).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); expect(errors).toEqual([]);
    await context.close();
  });
}
