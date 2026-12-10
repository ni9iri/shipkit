import type { APIRoute } from 'astro';
import { renderRobotsTxt } from '../seo.ts';
import site from '../site.config.ts';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(renderRobotsTxt(site), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
