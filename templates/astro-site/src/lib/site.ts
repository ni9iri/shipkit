export type Analytics = { readonly provider: 'off' } | { readonly provider: 'cloudflare'; readonly token: string };

export interface SiteParams {
  readonly brand: { readonly name: string };
  readonly domain: string;
  readonly worker: string;
  readonly analytics: Analytics;
}

export interface Site extends SiteParams {
  readonly url: URL;
  readonly previewWorker: string;
}

const HOSTNAME = /^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;
const PREVIEW_SUFFIX = '-preview';
const WORKER_NAME = new RegExp(`^(?!-)[a-z0-9-]{1,${63 - PREVIEW_SUFFIX.length}}(?<!-)$`);

export function defineSite(params: SiteParams): Site {
  if (params.brand.name.trim() === '') {
    throw new Error('site.config: brand.name is empty');
  }
  if (!HOSTNAME.test(params.domain) || params.domain.startsWith('www.')) {
    throw new Error(
      `site.config: domain "${params.domain}" must be a bare lowercase apex hostname, such as example.com`,
    );
  }
  if (!WORKER_NAME.test(params.worker)) {
    throw new Error(
      `site.config: worker "${params.worker}" must be lowercase letters, digits and inner hyphens, at most ${63 - PREVIEW_SUFFIX.length} characters`,
    );
  }
  if (params.analytics.provider === 'cloudflare' && !/^[0-9a-f]{32}$/.test(params.analytics.token)) {
    throw new Error('site.config: analytics.token must be the 32-character Cloudflare Web Analytics token');
  }
  return {
    ...params,
    url: new URL(`https://${params.domain}`),
    previewWorker: `${params.worker}${PREVIEW_SUFFIX}`,
  };
}
