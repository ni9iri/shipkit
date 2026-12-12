import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const wranglerBin = fileURLToPath(new URL('../../node_modules/wrangler/bin/wrangler.js', import.meta.url));

const READY_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 150;
const STOP_TIMEOUT_MS = 5_000;

export type PreviewServer = {
  baseUrl: string;
  stop: () => Promise<void>;
};

/** A free port from the OS, so the suite never collides with a running dev or preview server. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      if (address === null || typeof address === 'string') {
        probe.close();
        reject(new Error('Could not determine a free port'));
        return;
      }
      probe.close(() => resolve(address.port));
    });
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntilReady(baseUrl: string, child: ChildProcess, output: () => string) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Preview server exited before it was ready.\n${output()}`);
    }
    try {
      const res = await fetch(baseUrl, { signal: AbortSignal.timeout(2_000) });
      await res.arrayBuffer();
      if (res.status === 200) return;
    } catch {
      // Not accepting connections yet.
    }
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`Preview server not ready at ${baseUrl} after ${READY_TIMEOUT_MS}ms.\n${output()}`);
}

/**
 * Serves the existing build in dist/ with `wrangler dev`, the Workers static-assets runtime that
 * production uses, and resolves once the home page answers. It applies `wrangler.jsonc` as
 * deployed: trailing-slash handling, `_headers`, and the nearest 404.html for unknown paths,
 * which gives each locale its own 404 page. It runs locally and needs no Cloudflare credentials.
 * `vars` are passed to the Worker with `--var`, as a Project's own route tests need for its secrets.
 */
export async function startPreviewServer({
  vars = {},
}: {
  vars?: Record<string, string>;
} = {}): Promise<PreviewServer> {
  if (!existsSync(new URL('../../dist/404.html', import.meta.url))) {
    throw new Error('No build found in dist/. Run `npm run build` first.');
  }

  const port = await freePort();
  const inspectorPort = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;

  let log = '';
  const child = spawn(
    process.execPath,
    [
      wranglerBin,
      'dev',
      '--ip',
      '127.0.0.1',
      '--port',
      String(port),
      '--inspector-port',
      String(inspectorPort),
      '--show-interactive-dev-session=false',
      ...Object.entries(vars).flatMap(([name, value]) => ['--var', `${name}:${value}`]),
    ],
    // Own process group, so stop() takes down workerd too.
    {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
      env: { ...process.env, CLOUDFLARE_API_TOKEN: '', CLOUDFLARE_ACCOUNT_ID: '', WRANGLER_SEND_METRICS: 'false' },
    },
  );
  const collect = (chunk: Buffer) => {
    log = (log + chunk.toString()).slice(-4_000);
  };
  child.stdout?.on('data', collect);
  child.stderr?.on('data', collect);

  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));

  const killGroup = (signal: NodeJS.Signals) => {
    if (child.pid === undefined) return;
    try {
      process.kill(-child.pid, signal);
    } catch {
      // Already gone.
    }
  };

  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      killGroup('SIGTERM');
      const timedOut = await Promise.race([exited.then(() => false), sleep(STOP_TIMEOUT_MS).then(() => true)]);
      if (timedOut) killGroup('SIGKILL');
    }
    killGroup('SIGKILL');
  };

  try {
    await waitUntilReady(baseUrl, child, () => log);
  } catch (error) {
    await stop();
    throw error;
  }

  return { baseUrl, stop };
}
