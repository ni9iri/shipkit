/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_CF_ANALYTICS_TOKEN?: string;
  readonly BUILD_SHA?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
