import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Database, Statement } from '../../src/lib/admin/database.ts';

// A real local D1 database for the admin's query tests. Vitest runs with the Worker's resolve
// conditions (`browser`, `workerd`), under which Miniflare can't load in the test process, so the
// database runs in `wrangler dev` behind a small Worker that runs each statement it is sent.

const wranglerBin = fileURLToPath(new URL('../../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const migrations = fileURLToPath(new URL('../../migrations/', import.meta.url));
const OFFLINE = { CLOUDFLARE_API_TOKEN: '', CLOUDFLARE_ACCOUNT_ID: '', WRANGLER_SEND_METRICS: 'false' };

const WORKER = `export default {
  async fetch(request, env) {
    const { sql, params, method } = await request.json();
    try {
      const statement = env.DB.prepare(sql).bind(...params);
      return Response.json({ result: await statement[method]() });
    } catch (error) {
      return Response.json({ error: String(error?.message ?? error) }, { status: 500 });
    }
  },
};
`;

export interface LocalD1 {
  db: Database;
  dispose: () => Promise<void>;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() =>
        typeof address === 'object' && address ? resolve(address.port) : reject(new Error('no port')),
      );
    });
  });
}

function remoteDatabase(url: string): Database {
  const call = async (sql: string, params: unknown[], method: string) => {
    const response = await fetch(url, { method: 'POST', body: JSON.stringify({ sql, params, method }) });
    const body = (await response.json()) as { result?: unknown; error?: string };
    if (body.error !== undefined) throw new Error(body.error);
    return body.result;
  };
  const statement = (sql: string, params: unknown[]): Statement => ({
    bind: (...values) => statement(sql, values),
    all: <Row>() => call(sql, params, 'all') as Promise<{ results: Row[] }>,
    first: <Row>() => call(sql, params, 'first') as Promise<Row | null>,
    run: () => call(sql, params, 'run') as ReturnType<Statement['run']>,
  });
  return { prepare: (sql) => statement(sql, []) };
}

async function waitForServer(url: string, child: ChildProcess, log: () => string): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`wrangler dev exited.\n${log()}`);
    try {
      await fetch(url, { method: 'POST', body: JSON.stringify({ sql: 'SELECT 1', params: [], method: 'first' }) });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
  throw new Error(`wrangler dev not ready at ${url}.\n${log()}`);
}

/**
 * A fresh local D1 database in a temporary directory, with `migrations/` applied by
 * `wrangler d1 migrations apply --local`, as `npm run db:migrate:local` does. Needs no Cloudflare
 * account.
 */
export async function localD1(): Promise<LocalD1> {
  const dir = mkdtempSync(join(tmpdir(), 'admin-d1-'));
  const config = join(dir, 'wrangler.json');
  const state = join(dir, 'state');
  writeFileSync(join(dir, 'worker.js'), WORKER);
  writeFileSync(
    config,
    JSON.stringify({
      name: 'admin-d1-test',
      main: 'worker.js',
      compatibility_date: '2026-11-01',
      d1_databases: [
        { binding: 'DB', database_name: 'admin-test', database_id: 'admin-test', migrations_dir: migrations },
      ],
    }),
  );
  const env = { ...process.env, ...OFFLINE };
  execFileSync(
    process.execPath,
    [wranglerBin, 'd1', 'migrations', 'apply', 'DB', '--local', '--config', config, '--persist-to', state],
    { stdio: 'pipe', env },
  );

  const port = await freePort();
  const inspectorPort = await freePort();
  let log = '';
  const child = spawn(
    process.execPath,
    [
      wranglerBin,
      'dev',
      '--config',
      config,
      '--persist-to',
      state,
      '--ip',
      '127.0.0.1',
      '--port',
      String(port),
      '--inspector-port',
      String(inspectorPort),
      '--show-interactive-dev-session=false',
    ],
    { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], detached: true, env },
  );
  const collect = (chunk: Buffer) => {
    log = (log + chunk.toString()).slice(-4_000);
  };
  child.stdout?.on('data', collect);
  child.stderr?.on('data', collect);
  const exited = new Promise((resolve) => child.once('exit', resolve));
  const dispose = async () => {
    if (child.pid !== undefined && child.exitCode === null) {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {
        // Already gone.
      }
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5_000))]);
    }
    rmSync(dir, { recursive: true, force: true });
  };

  const url = `http://127.0.0.1:${port}/`;
  try {
    await waitForServer(url, child, () => log);
  } catch (error) {
    await dispose();
    throw error;
  }
  return { db: remoteDatabase(url), dispose };
}
