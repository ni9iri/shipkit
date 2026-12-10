import { expect, test } from '@playwright/test';
import { builtPages, internalPath, UNKNOWN_PATH } from '../tests/support/pages.ts';

const pages = builtPages();

// Reads links from the rendered DOM, so links a script adds are checked too.
for (const path of [...pages, UNKNOWN_PATH]) {
  test(`${path} links only to built pages, each with a trailing slash`, async ({ page }) => {
    await page.goto(path);
    const pageUrl = new URL(page.url());
    const hrefs = await page.locator('a[href]').evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));

    const bad = hrefs.filter((href) => {
      const target = internalPath(href, pageUrl);
      if (target === undefined || /\.[a-z0-9]+$/i.test(target)) return false;
      const pathname = target.split('?')[0] ?? target;
      return !pathname.endsWith('/') || !pages.includes(pathname);
    });
    expect(bad).toEqual([]);
  });
}
