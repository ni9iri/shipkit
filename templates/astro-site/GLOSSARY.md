# Glossary

Terms used in this site's code, docs, issues and PRs.

## Language

**Project**:
This website. It was started from the ShipKit Astro site Template and now lives on its own.
_Avoid_: app, instance, build

**Parameter file**:
`src/site.config.ts`, the one file that holds the brand name and share image, domain, Worker name, robots policy, business structured data, languages and contact channels.
_Avoid_: settings, env, constants

**Brand contract**:
`brand.json`: the brand's colours, fonts, radii, spacing and theme colour. The ShipKit design kit generates `src/styles/brand.css` from it.
_Avoid_: theme, design tokens file, style guide

**Primitive**:
A small component styled only from the Brand contract's token utilities: `Link`, `Button`, `Section`, `ResponsiveImage`, and the form controls in `src/components/form/` (`Field`, `TextInput`, `Textarea`, `Select`, `Checkbox`, `FormError`, `SubmitButton`).
_Avoid_: atom, widget, base component

**Contact channel**:
One way a visitor reaches the business (WhatsApp, Telegram, Zalo, phone, email or a booking link), configured in the parameter file's `contact`.
_Avoid_: social link, CTA

**Locale**:
One language the site is published in: an entry in the parameter file's `languages.locales`, with its URL code, `lang`, OG locale and text direction.
_Avoid_: language version, translation, region

**Default locale**:
The locale served at `/` when the prefix policy is `prefixDefaultLocale: false`. Every other locale is a prefixed locale, served at `/<code>/`.
_Avoid_: main language, fallback

**Dictionary**:
A locale's copy, in `src/i18n/dictionaries/<code>.ts`, typed by `Dictionary` in `src/i18n/types.ts`. Every dictionary has the default locale's keys.
_Avoid_: translations file, strings, messages

**Preview Worker**:
The Worker defined at the top level of `wrangler.jsonc`, named `<worker>-preview`. It serves pull request previews on `workers.dev` only and has no routes.
_Avoid_: staging, dev Worker

**Production Worker**:
The Worker defined by `env.production` in `wrangler.jsonc`. It serves the apex domain and `www` as custom domains.
_Avoid_: live site, prod env

**Preview alias**:
The stable `pr-<number>` name a pull request's preview version gets on the preview Worker.
_Avoid_: branch deploy, preview URL (that is the address the alias produces)
