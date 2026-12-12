## Inquiry form

The contact page's inquiry form posts to `POST /api/inquiry`, the one route that runs on the Worker. `docs/adr/{{adr}}` records why. Every other page is still a static asset.

**The build picks the Worker.** `npm run build` builds the preview Worker. `deploy.yml` builds with `CLOUDFLARE_ENV=production`, which builds `env.production`; `wrangler deploy` then deploys that build and ignores `--env`. `npm run deploy:dry-run` builds and dry-runs both.

| Name | Kind | Where it is set |
| --- | --- | --- |
| `TURNSTILE_SITE_KEY` | Build variable, public | GitHub variable, read by `deploy.yml` and `preview.yml`. CI builds with the test key. |
| `TURNSTILE_SECRET_KEY` | Worker secret | `wrangler secret put` on each Worker |
| `RESEND_API_KEY` | Worker secret | `wrangler secret put` on each Worker |
| `INQUIRY_TO_EMAIL` | Worker secret | `wrangler secret put` on each Worker |
| `INQUIRY_FROM_EMAIL` | Worker secret, optional | `wrangler secret put`. Defaults to `"<brand name>" <inquiry@<domain>>`. |

One-time setup:

1. **Turnstile.** In the Cloudflare dashboard, under Turnstile, add a widget for the apex domain (and the preview Worker's `workers.dev` hostname, if previews should take real submissions). Put its site key in the GitHub variable `TURNSTILE_SITE_KEY`.
2. **Resend.** Verify the domain in Resend, so it may send from `inquiry@<domain>`. Create an API key with sending access.
3. **Secrets.** Set them on the production Worker, and the same way on `<worker>-preview`:

   ```sh
   npx wrangler secret put TURNSTILE_SECRET_KEY --name <worker>
   npx wrangler secret put RESEND_API_KEY --name <worker>
   npx wrangler secret put INQUIRY_TO_EMAIL --name <worker>
   ```

   A Worker without them still serves the site; its form answers that it is not working, and logs the names that are missing, never their values.
4. **Rate limit (optional).** Turnstile and the honeypot field stop most spam. To cap floods too, add a zone rate limiting rule: path equals `/api/inquiry`, method `POST`, for example 5 requests per minute per IP, action Block.

Locally, copy `.env.example` to `.env`. It holds Turnstile's test keys, which always pass. Without a `RESEND_API_KEY` the form answers that it is not working; with one, it sends real email.

