import { defineConfig } from 'vitest/config';

// Each test stamps a Template through the real CLI, which copies files and runs git and the design kit.
export default defineConfig({ test: { testTimeout: 60_000 } });
