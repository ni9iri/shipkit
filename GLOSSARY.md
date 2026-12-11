# ShipKit

The kit Quyen starts every new web project from, so the design, structure, deployment and agent setup of one project carry over to the next.

## Language

**ShipKit**:
The reusable starting point for a new web project, covering the whole development cycle. It is made of Templates and Layers.
_Avoid_: boilerplate, the SaaS starter (that is one Template), shipwright

**Template**:
One stack-specific starting point inside ShipKit, such as the Astro site or the Next.js paid-access app.
_Avoid_: starter, boilerplate, scaffold

**Layer**:
One part of the development cycle that a Template carries: design kit, architecture, deployment, quality, or agent workflow.
_Avoid_: module, feature, concern

**Project**:
A website or web product started from ShipKit: a Scrutoire client site, one of Quyen's brand sites, or a venture product. An Othermind second-brain instance is not a Project.
_Avoid_: client instance, app, build

**Catalog**:
The list of UI tools the design kit knows about. Each entry has a kind, a status (adopted, trial, watch, reference or rejected), its purpose, a link, a license note and the date it was last reviewed.
_Avoid_: registry, tool list, stack list

**Brand contract**:
The one token file a Project fills in: brand name, colors for light and dark mode, font families with their loading source, radii, spacing scale and theme color.
_Avoid_: theme, design tokens file, brand config

**Adapter**:
A pure function that turns the Brand contract into the form one stack needs, such as a Tailwind `@theme` block (`tailwind-theme`) or CSS custom properties (`plain-css`).
_Avoid_: converter, generator, plugin

**Primitive**:
A small component the design kit gives a Template, styled only from the Brand contract: button, link, section, responsive image, form controls.
_Avoid_: atom, widget, base component

**UI ADR**:
The ADR the design kit writes into a Project. It records the UI stack, the reason, the Catalog entries used and the ShipKit commit the design kit came from.
_Avoid_: design decision doc, UI spec
