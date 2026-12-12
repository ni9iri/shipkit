import { TEAM_DOMAIN } from './guard.ts';

/** Where a Worker runs: the preview Worker (the wrangler.jsonc top level) or env.production. */
export type Target = 'preview' | 'production';

export interface AdminConfig {
  access: {
    /** `https://<team>.cloudflareaccess.com`, the Zero Trust team domain. */
    teamDomain: string;
    /** Each Access application's Application Audience (AUD) tag. Empty: that Worker's /admin/ answers 503. */
    aud: Record<Target, string>;
  };
  /** Each Worker's D1 database, from `npx wrangler d1 create <name>`. */
  database: Record<Target, { name: string; id: string }>;
}

const AUD = /^([0-9a-f]{64})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Checks `src/admin.config.ts` when it loads, so a typo fails the build, not a sign-in. */
export function defineAdmin(config: AdminConfig): AdminConfig {
  const problems = [
    !TEAM_DOMAIN.test(config.access.teamDomain) && 'access.teamDomain must be https://<team>.cloudflareaccess.com',
    ...(['preview', 'production'] as const).flatMap((target) => [
      !AUD.test(config.access.aud[target]) && `access.aud.${target} must be empty or a 64-character hex AUD tag`,
      !UUID.test(config.database[target].id) && `database.${target}.id must be a D1 database id`,
      config.database[target].name === '' && `database.${target}.name must be set`,
    ]),
  ].filter((problem) => problem !== false);
  if (problems.length > 0) throw new Error(`src/admin.config.ts: ${problems.join('; ')}`);
  return config;
}

/** The variables and D1 binding one Worker needs, for scripts/wrangler-config.ts. */
export function adminWorkerConfig(config: AdminConfig, target: Target) {
  return {
    vars: { CF_ACCESS_TEAM_DOMAIN: config.access.teamDomain, CF_ACCESS_AUD: config.access.aud[target] },
    d1_databases: [
      {
        binding: 'DB',
        database_name: config.database[target].name,
        database_id: config.database[target].id,
        migrations_dir: 'migrations',
      },
    ],
  };
}
