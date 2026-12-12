import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';

// The form Primitives on their demo page, /primitives/forms/ (noindex, outside the sitemap and llms.txt).
const DEMO = '/primitives/forms/';

/** The inquiry form's focusable controls, in the order Tab must reach them. */
const TAB_ORDER = ['name', 'email', 'phone', 'topic', 'message', 'consent'];

/** Whether the element draws a visible outline or ring while focused. */
async function focusIndicator(control: Locator) {
  return control.evaluate((el) => {
    const style = getComputedStyle(el);
    // The browser's default focus ring is outline-style: auto, which a bare "has an outline"
    // check would also accept. The brand ring is a solid outline of at least 2px.
    const ring = style.outlineStyle === 'solid' && Number.parseFloat(style.outlineWidth) >= 2;
    return { matchesFocusVisible: el.matches(':focus-visible'), visible: ring };
  });
}

async function blockingViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.map((v) => ({ id: v.id, impact: v.impact, targets: v.nodes.map((n) => n.target.join(' ')) }));
}

test('Tab moves through the fields in order, and every control shows a :focus-visible indicator', async ({ page }) => {
  await page.goto(DEMO);
  await page.locator('#name').focus();
  const submit = page.locator('#inquiry button[type="submit"]');
  const controls = [...TAB_ORDER.map((id) => page.locator(`#${id}`)), submit];

  for (const [index, control] of controls.entries()) {
    if (index > 0) await page.keyboard.press('Tab');
    await expect(control).toBeFocused();
    expect(await focusIndicator(control)).toEqual({ matchesFocusVisible: true, visible: true });
  }
});

test('the empty inquiry form fails native validation on its required fields and does not submit', async ({ page }) => {
  await page.goto(DEMO);
  await page.locator('#inquiry button[type="submit"]').click();
  await expect(page).toHaveURL(DEMO);
  const invalid = await page.locator('#inquiry :invalid:not(form)').evaluateAll((els) => els.map((el) => el.id));
  expect(invalid).toEqual(['name', 'email', 'topic', 'message', 'consent']);
});

test('a server-rendered error sets aria-invalid and describes the field with its hint and error', async ({ page }) => {
  await page.goto(DEMO);
  const form = page.locator('#inquiry-errors');
  const invalid = form.locator('[aria-invalid="true"]');
  expect(await invalid.evaluateAll((els) => els.map((el) => el.id))).toEqual([
    'errors-email',
    'errors-topic',
    'errors-message',
    'errors-consent',
  ]);

  for (const id of ['errors-email', 'errors-message']) {
    const control = page.locator(`#${id}`);
    await expect(control).toHaveAttribute('aria-describedby', `${id}-hint ${id}-error`);
    await expect(page.locator(`#${id}-hint`)).toBeVisible();
    await expect(page.locator(`#${id}-error`)).toBeVisible();
    const [hint, error] = await Promise.all(
      [`#${id}-hint`, `#${id}-error`].map(async (selector) => (await page.locator(selector).textContent())?.trim()),
    );
    await expect(control).toHaveAccessibleDescription(`${hint} ${error}`);
  }
  await expect(page.locator('#errors-name')).not.toHaveAttribute('aria-invalid');

  const summary = form.getByRole('alert');
  await expect(summary).toBeVisible();
  const links = await summary.locator('a').evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  expect(links).toEqual(['#errors-email', '#errors-topic', '#errors-message', '#errors-consent']);
  await summary.locator('a').first().click();
  await expect(page.locator('#errors-email')).toBeFocused();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`has no axe violations in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(DEMO);
    expect(await blockingViolations(page)).toEqual([]);
  });
}

test('lays out right to left and has no axe violations in RTL', async ({ page }) => {
  await page.goto(DEMO);
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
  });
  const checkbox = await page.locator('#consent').boundingBox();
  const label = await page.locator('label[for="consent"]').boundingBox();
  expect(checkbox && label && checkbox.x > label.x).toBe(true);
  const hintPadding = await page
    .locator('#consent-hint')
    .evaluate((el) => [getComputedStyle(el).paddingLeft, getComputedStyle(el).paddingRight]);
  expect(hintPadding[0]).toBe('0px');
  expect(hintPadding[1]).not.toBe('0px');
  expect(await blockingViolations(page)).toEqual([]);
});
