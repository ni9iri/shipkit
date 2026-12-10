import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { builtPages, UNKNOWN_PATH } from '../tests/support/pages.ts';

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
];

for (const viewport of VIEWPORTS) {
  for (const path of [...builtPages(), UNKNOWN_PATH]) {
    test(`${path} at ${viewport.name} has no serious or critical axe violations`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(path);
      const { violations } = await new AxeBuilder({ page }).analyze();
      const blocking = violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => ({ id: v.id, impact: v.impact, targets: v.nodes.map((n) => n.target.join(' ')) }));
      expect(blocking).toEqual([]);
    });
  }
}
