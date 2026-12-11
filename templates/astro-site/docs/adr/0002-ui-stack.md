# 2. UI stack

Status: accepted

Date: 2026-12-10

## Context

The ShipKit design kit chose this Project's UI stack from these inputs and its Catalog:

- Template: astro-site
- Surface: content-site
- Admin: none
- Look: client
- Allowed trial entries: none

## Decision

| Surface | Stack | Adapter |
| --- | --- | --- |
| content-site | astro-site tokens and primitives | tailwind-theme |

Reason: A content site on the Astro site Template keeps the Template's own tokens and primitives, so it carries the Project's brand instead of a shared design system. Catalog entries: Stageshow (adopted). Adapter: tailwind-theme.

Catalog entries used:

| Name | Kind | Status | Link |
| --- | --- | --- | --- |
| Stageshow | skill | adopted | https://github.com/benjitaylor/skills/tree/main/stageshow |

## Consequences

- The content-site tokens live in `src/styles/brand.css`, generated from the Brand contract by the `tailwind-theme` Adapter.
- The UI section in `AGENTS.md` names these tools for agents, and `design-kit apply` keeps it current.
- Changing the stack or the brand takes `design-kit apply --redesign`, which writes a new UI ADR that replaces this one.

## Brand

- Name: Example Studio
- Contract: `brand.json`
- Hash: `sha256:70c2b1a4e9a4de9b035aeef05d2e66af7c051df86567f47291da73baf105cf81`

| Token | Value |
| --- | --- |
| `themeColor` | `#1d4ed8` |
| `colors.light.accent` | `#f59e0b` |
| `colors.light.accent-foreground` | `#111827` |
| `colors.light.background` | `#ffffff` |
| `colors.light.border` | `#e5e7eb` |
| `colors.light.foreground` | `#111827` |
| `colors.light.muted` | `#f3f4f6` |
| `colors.light.muted-foreground` | `#4b5563` |
| `colors.light.primary` | `#1d4ed8` |
| `colors.light.primary-foreground` | `#ffffff` |
| `colors.dark.accent` | `#fbbf24` |
| `colors.dark.accent-foreground` | `#0b1120` |
| `colors.dark.background` | `#0b1120` |
| `colors.dark.border` | `#374151` |
| `colors.dark.foreground` | `#f9fafb` |
| `colors.dark.muted` | `#1f2937` |
| `colors.dark.muted-foreground` | `#9ca3af` |
| `colors.dark.primary` | `#60a5fa` |
| `colors.dark.primary-foreground` | `#0b1120` |
| `fonts.body` | `Inter Variable, system-ui, sans-serif (fontsource @fontsource-variable/inter; preload: inter-latin-wght-normal.woff2)` |
| `fonts.heading` | `Example Display, Georgia, serif (self-hosted: /fonts/example-display-400.woff2 400 normal preload: true; /fonts/example-display-700.woff2 700 normal)` |
| `radii.full` | `9999px` |
| `radii.lg` | `1rem` |
| `radii.md` | `0.5rem` |
| `radii.sm` | `0.25rem` |
| `spacing.gutter` | `1.5rem` |
| `spacing.section` | `6rem` |
| `spacing.stack` | `1rem` |

## Source

The design kit came from ShipKit commit `ee0399074e539d2fe2ed7f0253de39689d059404`.
