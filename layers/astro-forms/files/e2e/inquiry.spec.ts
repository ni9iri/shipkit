import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

// The inquiry form on the contact page, with and without JavaScript. No case here reaches
// Siteverify or Resend: tests/inquiry.test.ts covers those with stubs.

const CONTACT = '/contact/';

async function fill(page: Page, { email }: { email: string }) {
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Ada Lovelace');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill(email);
  await page.getByRole('combobox', { name: 'Topic', exact: true }).selectOption('redesign');
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('We would like a new site before spring.');
  await page.getByRole('checkbox', { name: 'You may contact me about this inquiry', exact: true }).check();
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('posts, then shows the server’s errors with the summary focused and the values kept', async ({ page }) => {
    await page.goto(CONTACT);
    // Passes the browser's email check, fails the server's.
    await fill(page, { email: 'ada@example' });
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page).toHaveURL('/api/inquiry');
    const summary = page.locator('#inquiry-errors');
    await expect(summary).toBeFocused();
    await expect(summary.getByRole('link')).toHaveText(['Enter an email address like name@example.com.']);
    await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toHaveValue('ada@example');
    await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Ada Lovelace');
    await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue(
      'We would like a new site before spring.',
    );
    await expect(page.locator('#inquiry noscript p')).toContainText('The spam check needs JavaScript.');

    // Valid now, but with no Turnstile token the server cannot accept it.
    await page.getByRole('textbox', { name: 'Email', exact: true }).fill('ada@example.com');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.locator('#inquiry-failed')).toBeFocused();
    await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toHaveValue('ada@example.com');
  });
});

test.describe('with JavaScript', () => {
  /** A stand-in for Turnstile's script: each widget gets a token field, as the real one fills in. */
  const FAKE_TURNSTILE = `
    window.turnstile = {
      render(el, { callback }) {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = 'cf-turnstile-response';
        input.value = 'XXXX.DUMMY.TOKEN.XXXX';
        el.append(input);
        callback();
        return 'widget';
      },
    };
    window[new URL(document.currentScript.src).searchParams.get('onload')]();
  `;

  test('loads Turnstile on first focus, posts with fetch and swaps in the errors', async ({ page }) => {
    const loads: string[] = [];
    await page.route('https://challenges.cloudflare.com/**', (route) => {
      loads.push(route.request().url());
      return route.fulfill({ contentType: 'text/javascript', body: FAKE_TURNSTILE });
    });
    await page.goto(CONTACT);
    await page.waitForLoadState('networkidle');
    expect(loads).toEqual([]);

    await fill(page, { email: 'ada@example' });
    await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page.locator('#inquiry-errors')).toBeFocused();
    await expect(page).toHaveURL(CONTACT);
    await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toHaveValue('ada@example');
    // The swapped-in form gets a fresh widget, and so a fresh token, from the script already loaded.
    await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Send message' })).toBeEnabled();
    expect(loads).toHaveLength(1);

    // axe needs JavaScript, so it checks the error state here rather than in the test above.
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });
});
