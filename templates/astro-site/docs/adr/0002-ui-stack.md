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

## Source

The design kit came from ShipKit commit `c7197f3f1ae918883431879d7bffc5686b5c3b98`.
