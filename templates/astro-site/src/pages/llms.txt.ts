import type { APIRoute } from 'astro';
import { useTranslations } from '../i18n/index.ts';
import { renderLlmsTxt } from '../seo.ts';
import site from '../site.config.ts';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(renderLlmsTxt(site, useTranslations), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
