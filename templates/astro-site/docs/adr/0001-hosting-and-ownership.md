# 1. Hosting on Cloudflare Workers static assets, with the domain and hosting owned by the developer

Status: accepted

## Context

The site is fully static: `astro build` writes every page into `dist/`. Cloudflare can serve that from Pages or from a Worker with static assets. Cloudflare now builds new features for Workers first, and Workers gives one config file (`wrangler.jsonc`) with named environments, so a preview and a production target can sit side by side.

A Project also needs one clear answer to "who owns the domain and the hosting account", because DNS, certificates and deploy credentials all hang off it.

## Decision

- The site deploys as **Cloudflare Workers static assets**, with no Worker script. `wrangler.jsonc` has two targets:
  - the top level, the **preview Worker** `<worker>-preview`, on `workers.dev` only, which receives a preview version per pull request;
  - `env.production`, the **production Worker** `<worker>`, on the apex domain and `www` as custom domains, with `workers.dev` turned off.
- Production deploys only from GitHub Actions, after CI passes on `main`. Nobody deploys production from a laptop.
- The **apex is canonical**. `www` is attached so it resolves, and redirects to the apex through a zone Redirect Rule (see `docs/deploy.md`).
- The **developer owns the hosting**: the Cloudflare account that holds the Workers and the API token in GitHub secrets. The **domain zone** sits in that same account, so custom domains get DNS and certificates automatically. When a client owns the registration, the client keeps the registrar account and points the nameservers at the developer's Cloudflare account. The Project's README records which account holds the zone.

## Consequences

- One parameter file sets the Worker and domain names. `wrangler.jsonc` is generated from it, so the two can't disagree.
- Custom domains need the zone in the deploying account. A zone held in another account has to move, or the Workers have to move to that account.
- `www` redirects need a zone rule, because static assets alone can't redirect by hostname.
- Moving to another host means replacing `wrangler.jsonc`, `public/_headers` (a Cloudflare format) and the deploy workflows. The site itself is portable static files.
