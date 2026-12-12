## Small admin

`/admin/` runs on the Worker behind Cloudflare Access, and keeps its data in D1. `docs/adr/{{adr}}` records why. The Worker checks the Access token itself, so a Worker URL that Access doesn't cover, such as `workers.dev`, answers 403. Its settings are in `src/admin.config.ts`, which `npm run wrangler:config` writes into `wrangler.jsonc`; none of them is a secret.

| Setting in `src/admin.config.ts` | Where it comes from |
| --- | --- |
| `access.teamDomain` | The Zero Trust team domain, `https://<team>.cloudflareaccess.com`, shown in Zero Trust → Settings |
| `access.aud.production`, `access.aud.preview` | Each Access application's Application Audience (AUD) tag, shown on its overview |
| `database.production`, `database.preview` | `npx wrangler d1 create <name>` prints each database's id |

One-time setup:

1. **D1.** Create one database per Worker, and put each name and id in `src/admin.config.ts`:

   ```sh
   npx wrangler d1 create <worker>-admin
   npx wrangler d1 create <worker>-preview-admin
   ```

   Then add D1 Edit to the `CLOUDFLARE_API_TOKEN` (Account → D1 → Edit): `deploy.yml` and `preview.yml` run `wrangler d1 migrations apply DB --remote` before each deploy. To apply them by hand, `npx wrangler d1 migrations apply DB --remote --env production` (or `--env=""` for the preview database).
2. **Access application for production.** In Zero Trust → Access → Applications, add a self-hosted application for `<domain>/admin` and `www.<domain>/admin`, session duration 24 hours. Add an Allow policy naming the people who run the site, by email or an email list, with one sign-in method (the one-time PIN works with no identity provider). Copy its AUD tag into `access.aud.production`, and the team domain into `access.teamDomain`.
3. **Access for previews.** In Workers & Pages → `<worker>-preview` → Settings → Domains & Routes, select Enable Cloudflare Access for `workers.dev` and for Preview URLs. Copy the AUD tag the dialog shows into `access.aud.preview`. Without it, previews answer 503 on `/admin/`, and the public pages still work.
4. **Deploy.** Commit `src/admin.config.ts` and merge. The first deploy applies the migrations, then the Worker.

Until an AUD tag is set, that Worker's `/admin/` answers 503 to everyone. To revoke someone, remove them from the policy; their current session ends with it (Access → Users → revoke, for at once).

Locally, run `npm run db:migrate:local` once, then `npm run dev`: on `localhost`, `/admin/` signs you in as `dev-bypass@localhost`. A built Worker, even on `wrangler dev`, always asks for the Access token.

