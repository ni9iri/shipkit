// The part of Cloudflare D1's API the admin uses, so its code type-checks and runs in tests
// without the Workers types. A D1 binding (`env.DB`) satisfies it.

export interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  all<Row = Record<string, unknown>>(): Promise<{ results: Row[] }>;
  first<Row = Record<string, unknown>>(): Promise<Row | null>;
  run(): Promise<{ meta: { changes: number; last_row_id: number } }>;
}

export interface Database {
  prepare(query: string): Statement;
}

/** The `DB` binding from the Worker's env, or an error naming what to set up. */
export function adminDatabase(env: { DB?: unknown }): Database {
  const db = env.DB as Partial<Database> | undefined;
  if (typeof db?.prepare !== 'function') {
    throw new Error('The admin has no D1 binding named DB; see src/admin.config.ts and docs/deploy.md.');
  }
  return db as Database;
}
