import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('the header menu on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('opens from the keyboard, tabs through its links, and closes on Escape with focus back on the button', async ({
    page,
  }) => {
    await page.goto('/');
    const button = page.locator('[data-menu-button]');
    const menu = page.locator(`#${await button.getAttribute('aria-controls')}`);
    const links = menu.locator('a');

    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeHidden();

    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(menu).toBeVisible();

    const count = await links.count();
    expect(count).toBeGreaterThan(0);
    for (let index = 0; index < count; index++) {
      await page.keyboard.press('Tab');
      await expect(links.nth(index)).toBeFocused();
    }

    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    await page.keyboard.press('Space');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Space');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  test('has no serious or critical axe violations while open', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-menu-button]').click();
    const { violations } = await new AxeBuilder({ page }).analyze();
    const blocking = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id);
    expect(blocking).toEqual([]);
  });
});

test('the header shows its links and no menu button on a desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.locator('[data-menu-button]')).toBeHidden();
  await expect(page.locator('#site-menu a').first()).toBeVisible();
});
