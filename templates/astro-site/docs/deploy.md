# Deploy runbook

The site deploys as Cloudflare Workers static assets. `docs/adr/0001-hosting-and-ownership.md` records why, and who owns what.

| Target | `wrangler.jsonc` | Worker | Served on | Deployed by |
| --- | --- | --- | --- | --- |
| Preview | top level | `<worker>-preview` | `pr-<number>-<worker>-preview.<subdomain>.workers.dev` | `preview.yml` on every pull request |
| Production | `env.production` | `<worker>` | apex domain and `www` | `deploy.yml` after CI passes on `main` |

`<worker>` and the domain come from `src/site.config.ts`.

## Without credentials

Both deploy workflows start with a `credentials` job. When the `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` secret is missing, as it is on a new repository or a fork PR, that job prints a "deploy skipped" notice. The deploy job is then marked skipped, not failed, and CI stays green.

`npm run deploy:dry-run` checks the config for both targets with no credentials at all.

## One-time setup

1. **Zone.** Add the domain to the Cloudflare account that will host the Workers, and point the registrar's nameservers at Cloudflare. Wait for the zone to show Active.
2. **API token.** In that account, create an API token from the "Edit Cloudflare Workers" template. Scope it to the one account and to the Project's zone.
3. **Secrets and variables.** In the GitHub repository, under Settings → Secrets and variables → Actions:
   - Secrets:
     - `CLOUDFLARE_API_TOKEN`: the token from step 2;
     - `CLOUDFLARE_ACCOUNT_ID`: the account ID from the Cloudflare dashboard.
   - Variables (optional):
     - `PUBLIC_CF_ANALYTICS_TOKEN`: 32-character lowercase hex Cloudflare Web Analytics token. Used only by `deploy.yml` for production builds; previews and CI stay without it.
4. **Preview Worker.** Version uploads need an existing Worker. Create the preview Worker once from a checkout of `main`:

   ```sh
   npm ci && SITE_ENV=preview npm run build
   CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… npx wrangler deploy --env=""
   ```

   Preview URLs need the account's `workers.dev` subdomain. The dashboard asks for it on first use.
5. **Production.** Push to `main`, or run "Deploy production" by hand from the Actions tab. The first deploy creates the production Worker and attaches the apex and `www` custom domains, with DNS records and certificates.
6. **www redirect.** In the zone, add a Redirect Rule: hostname equals `www.<domain>` → `concat("https://<domain>", http.request.uri.path)`, status 301, keep the query string.

## Checks after a deploy

- [ ] The "Deploy production" run succeeded and logged the deployed version ID.
- [ ] `https://<domain>/` loads and `https://www.<domain>/` redirects to it with a 301.
- [ ] `curl -sI https://<domain>/` shows the five headers from `public/_headers`.
- [ ] A file under `https://<domain>/_astro/` returns `Cache-Control: public, max-age=31536000, immutable`.

## Rolling back

Workers keeps earlier versions. To return production to the previous one:

```sh
npx wrangler rollback --env production
```

Or pick a version in the dashboard under Workers & Pages → `<worker>` → Deployments. Then revert the bad commit on `main`, so the next deploy doesn't bring it back.

## Renaming the Worker or moving the domain

Change `worker` or `domain` in `src/site.config.ts`, run `npm run build` and commit both files. The next deploy creates a new Worker under the new name. Delete the old Worker in the dashboard once the new one serves the domain.
