import { defineConfig, devices } from '@playwright/test';

// Browser checks against the built site. Run `npm run build` first. The HTTP tests in tests/
// cover what needs no browser; these cover console errors, accessibility and rendered links.
const port = 4329;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // `--ignore-lock` keeps astro preview in the foreground: without it Astro daemonizes the preview
    // when it detects an AI agent, and the server would outlive the run.
    command: `node node_modules/astro/bin/astro.mjs preview --host 127.0.0.1 --port ${port} --ignore-lock`,
    url: `http://127.0.0.1:${port}`,
    // Never test a server left over from another run: it may serve an older build.
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
