/** Every voice option on the "new video" page can be chosen, and the chosen one looks chosen: on a computer and by touch, dark and light. */
import { test, expect, type Page } from '@playwright/test';

const OPTIONS = ['recording', 'auto', 'none', 'elevenlabs'];
/** What the eye sees of each card: its border and its background. */
const looks = (page: Page) => page.locator('input[name=voice]').evaluateAll((all) => all.map((i) => { const s = getComputedStyle(i.closest('label')!); return { value: (i as HTMLInputElement).value, on: (i as HTMLInputElement).checked, look: `${s.borderColor} ${s.backgroundColor}`, mark: !!i.closest('label')!.querySelector('[data-chosen]') }; }));

for (const [name, size, touch] of [['computer', { width: 1366, height: 900 }, false], ['phone', { width: 390, height: 844 }, true]] as const) for (const theme of ['dark', 'light']) {
  test(`voice options, ${name}, ${theme}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: size, hasTouch: touch, isMobile: touch, baseURL }); const page = await context.newPage();
    await context.addCookies([{ name: 'rm_theme', value: theme, url: baseURL! }]);
    await page.goto('/register'); await page.fill('input[autocomplete=name]', 'Voice User'); await page.fill('input[type=email]', `voice${Date.now()}${theme}@example.test`); await page.fill('input[type=password]', 'correct horse battery');
    await page.click('button[type=submit]'); await page.waitForURL('**/shorts');
    await page.goto('/shorts/new'); const cards = page.locator('label:has(input[name=voice])'); await expect(cards).toHaveCount(4);
    for (const i of [1, 2, 3, 0]) {
      if (touch) await cards.nth(i).tap(); else await cards.nth(i).click();
      await expect(cards.nth(i).locator('input')).toBeChecked(); await page.waitForTimeout(250); // the colour change is short
      const now = await looks(page); expect(now.map((x) => x.value)).toEqual(OPTIONS);
      const other = new Set(now.filter((x) => !x.on).map((x) => x.look)); expect(other.size).toBe(1); expect(other.has(now[i].look), 'the chosen card looks like the others').toBe(false);
      expect(now.map((x) => x.mark)).toEqual(OPTIONS.map((_, k) => k === i));
    }
    await cards.nth(0).locator('input').focus(); await page.keyboard.press('ArrowDown'); await expect(cards.nth(1).locator('input')).toBeChecked();
    await context.close();
  });
}
