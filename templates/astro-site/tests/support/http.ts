import * as cheerio from 'cheerio';
import { inject } from 'vitest';

export type Html = cheerio.CheerioAPI;

/** Requests a path on the preview server. Redirects are not followed unless `init` asks. */
export function fetchPath(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(new URL(path, inject('baseUrl')), { redirect: 'manual', ...init });
}

/** Fetches a path and parses the body. */
export async function fetchHtml(path: string): Promise<{ response: Response; $: Html }> {
  const response = await fetchPath(path);
  return { response, $: cheerio.load(await response.text()) };
}
