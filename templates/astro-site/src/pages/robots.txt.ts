import type { APIRoute } from 'astro';
import { siteEnv } from '../lib/env.ts';
import { renderRobotsTxt } from '../seo.ts';
import site from '../site.config.ts';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(renderRobotsTxt(site, { preview: siteEnv() === 'preview' }), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
