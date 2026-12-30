/** Style and gifts: the owner adds a gift once, picks the 3D style, and the next video ends with that gift. Phone and computer, dark and light. */
import { test, expect } from '@playwright/test';

for (const [name, size, theme] of [['computer', { width: 1366, height: 900 }, 'dark'], ['phone', { width: 390, height: 844 }, 'light']] as const) {
  test(`style and gifts, ${name}, ${theme}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: size, baseURL, locale: 'he-IL' }); const page = await context.newPage(); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
    await context.addCookies([{ name: 'rm_theme', value: theme, url: baseURL! }]);
    await page.goto('/register'); await page.fill('input[autocomplete=name]', 'Gift User'); await page.fill('input[type=email]', `gift${Date.now()}${theme}@example.test`); await page.fill('input[type=password]', 'correct horse battery');
    await page.click('button[type=submit]'); await page.waitForURL('**/shorts');

    // Before there is a gift, the form says where to add one, and videos stay in the style they always had.
    await page.goto('/shorts/new'); await expect(page.locator('input[name=style][value=classic]')).toBeChecked(); await expect(page.getByRole('link', { name: /עוד אין מתנות/ })).toBeVisible();

    await page.goto('/shorts/settings'); await page.locator('label').filter({ has: page.locator('input[name=style][value=depth]') }).click(); await expect(page.locator('input[name=style][value=depth]')).toBeChecked();
    await page.getByRole('button', { name: 'להוסיף מתנה' }).click(); const gift = page.locator('[data-gift]'); await expect(gift).toHaveCount(1); await expect(gift).toContainText('חסרים שם או מילה');
    await gift.getByLabel('מה המתנה').fill('10 פרומפטים לעסק'); await gift.getByLabel('המילה לתגובות').fill('פרו מפט'); await expect(gift.getByLabel('המילה לתגובות')).toHaveValue('פרומפט');
    await gift.getByLabel('מה יש בפנים').fill('הצעת מחיר\nתשובה ללקוח\nפוסט שבועי\nשורה רביעית'); await expect(gift.getByLabel('מה יש בפנים')).toHaveValue('הצעת מחיר\nתשובה ללקוח\nפוסט שבועי');
    const saved = page.waitForResponse((r) => r.url().endsWith('/api/shorts/settings') && r.request().method() === 'PUT'); await page.locator('form').filter({ has: gift }).locator('button.btn-primary').click(); expect((await saved).ok()).toBe(true);
    await page.reload(); await expect(page.locator('[data-gift]')).toHaveCount(1); await expect(page.locator('[data-gift]').getByLabel('המילה לתגובות')).toHaveValue('פרומפט');

    await page.goto('/shorts/new'); await expect(page.locator('input[name=style][value=depth]')).toBeChecked(); await expect(page.getByLabel('מתנה בסוף הסרטון')).toContainText('10 פרומפטים לעסק (פרומפט)');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); expect(errors).toEqual([]);
    await context.close();
  });
}
