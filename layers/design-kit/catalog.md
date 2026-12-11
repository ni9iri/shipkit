# Catalog

The UI tools the design kit knows about, and how far each one is trusted. The decision rules read the table below, so keep it a single Markdown table with these columns.

- **kind**: `design-system`, `behaviour-library`, `gallery`, `skill` or `css-framework`.
- **status**: `adopted` (used by the decision rules), `trial` (used only when a Project allows it), `watch` (announced, not yet evaluated), `reference` (look at or copy from, never install), `rejected`.
- **last_reviewed**: `YYYY-MM-DD`. Adopted and trial entries are due for review 90 days after this date.

A new tool enters as `watch`. Gallery pieces are copied into Projects only, never into ShipKit, and each copy keeps its source URL and license.

| name | kind | status | purpose | link | license | last_reviewed |
| --- | --- | --- | --- | --- | --- | --- |
| Stageshow | skill | adopted | Faux product UI for marketing visuals: hero and feature-card stills and cursor demos, rendered in a separate React sandbox into static images or video (do not add React to an Astro site). | https://github.com/benjitaylor/skills/tree/main/stageshow | MIT; the bundled example artwork is excluded | 2026-11-21 |
| DaisyUI | css-framework | adopted | Component classes on Tailwind for the Next.js app Template. | https://daisyui.com | MIT | 2026-11-21 |
| Astryx | design-system | trial | React component system for apps and dashboards (package @astryxdesign/core, beta). Needs client-side React, so never inside an Astro site. Trial verdict (#17): conditional pass. Stays trial until #38 ships the strict lint rule, globals.css imported first, a form wrapper for the field workarounds and a VND Intl helper. | https://astryx.atmeta.com | MIT | 2026-12-10 |
| Vercel UI SDK | behaviour-library | watch | Headless UI behaviours (focus, keyboard navigation, popups, ARIA) with adapters per framework (beta). | https://github.com/vercel-labs/ui | Apache-2.0 | 2026-11-21 |
| 21st.dev | gallery | reference | Community React component gallery to copy pieces from. | https://21st.dev | Varies by author; check each component before copying | 2026-11-21 |
| Magic UI | gallery | reference | Animated React and Tailwind components to copy into a Project. | https://magicui.design | MIT | 2026-11-21 |
| React Bits | gallery | reference | Animated React components to copy into a Project. | https://reactbits.dev | MIT + Commons Clause; forbids bundling its components | 2026-11-21 |
| Uiverse | gallery | reference | Community HTML and CSS UI elements to copy from. | https://uiverse.io | MIT | 2026-11-21 |
| Mobbin | gallery | reference | Screenshot library of real app screens and flows, for layout ideas. | https://mobbin.com | Proprietary; screenshots for reference only | 2026-11-21 |
