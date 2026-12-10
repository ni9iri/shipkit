# Glossary

Terms used in this site's code, docs, issues and PRs.

## Language

**Project**:
This website. It was started from the ShipKit Astro site Template and now lives on its own.
_Avoid_: app, instance, build

**Parameter file**:
`src/site.config.ts`, the one file that holds the brand name, domain, Worker name and analytics setting.
_Avoid_: settings, env, constants

**Preview Worker**:
The Worker defined at the top level of `wrangler.jsonc`, named `<worker>-preview`. It serves pull request previews on `workers.dev` only and has no routes.
_Avoid_: staging, dev Worker

**Production Worker**:
The Worker defined by `env.production` in `wrangler.jsonc`. It serves the apex domain and `www` as custom domains.
_Avoid_: live site, prod env

**Preview alias**:
The stable `pr-<number>` name a pull request's preview version gets on the preview Worker.
_Avoid_: branch deploy, preview URL (that is the address the alias produces)
