import type { AstroIntegration } from 'astro';

/**
 * Sets `__ADMIN_DEV_SIGN_IN__`, which src/middleware.ts reads, to true for `astro dev` and false
 * for every other command. It is keyed off the command, not `import.meta.env.DEV`, which an
 * `astro build` run with NODE_ENV=development or test also sets: no build, however it is run, can
 * hold the dev sign-in. tests/admin-route.test.ts checks the built Worker for it.
 */
export function smallAdmin(): AstroIntegration {
  return {
    name: 'small-admin',
    hooks: {
      'astro:config:setup': ({ command, updateConfig }) => {
        updateConfig({ vite: { define: { __ADMIN_DEV_SIGN_IN__: JSON.stringify(command === 'dev') } } });
      },
    },
  };
}
