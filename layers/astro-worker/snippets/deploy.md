## The Worker

Every page is still a static asset. The routes that `run_worker_first` lists in `scripts/wrangler-config.ts` run on the Worker; the sections below say which, and what each needs.

**The build picks the Worker.** `npm run build` builds the preview Worker. `deploy.yml` builds with `CLOUDFLARE_ENV=production`, which builds `env.production`; `wrangler deploy` then deploys that build and ignores `--env`. `npm run deploy:dry-run` builds and dry-runs both.

