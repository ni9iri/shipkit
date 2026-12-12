# Astro Worker switch

Shared code for the astro-site add-ons that need a Worker: `layers/astro-forms` (the inquiry form) and `layers/astro-admin` (the small admin). It is a module, with no CLI or add-on of its own.

- `workerEdits()` moves a static Project onto `@astrojs/cloudflare` with every page still prerendered. `applyAddOn` runs it only when the Project has no Worker yet (`hasWorker`: the adapter is in `package.json`), so whichever add-on is applied first makes the switch.
- `workerFirstEdit()` adds an add-on's paths to `run_worker_first` in `scripts/wrangler-config.ts`, kept sorted so the order add-ons run in doesn't change it; `applyAddOn` then regenerates `wrangler.jsonc`.
- `applyChange()` copies an add-on's files and applies its edits, which may anchor on the switch's text or on the files being copied. It checks all of it first: an edit whose text the Project doesn't hold exactly once, or a new file that already exists, fails the whole change with every problem named and changes nothing.
- `tests/template.ts` copies the astro-site Template for the add-ons' tests, as `bootstrap init` would.

Both add-ons' `tests/apply.test.ts` and `tests/project.test.ts` cover it, and both CI workflows run on changes here.
