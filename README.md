# forge-registry

Shared registry of reusable React components, page sections, and utilities for use across different projects through shadcn's registry model. Consumers receive editable source files. The TanStack Start app in this repository is the development showroom. Its foundation follows [Cove](https://github.com/mugnavo/cove) directly; it has no dependency on forge-template. See the [showroom architecture and migration guide](./docs/showroom.md).

Browse the [live showroom](https://registry.the-corner.swiss/) to preview the components, layouts, pages, and plugins.

The UI uses Base UI primitives, props-driven content, and framework shims. The registry also includes an intranet layout for internal websites. The showroom owns its locale configuration and dictionaries.

## Source releases and maintenance

See the [changelog](CHANGELOG.md) for unreleased changes and links to release notes.

Follow the [shared release procedure](https://github.com/the-factory-forge/home/blob/main/docs/workflows/release-source.md)
for version choice, publication and recovery. Run the [registry release checks](docs/agent-workflow.md#registry-release-checks) against the exact candidate.

Use the shared [release skill](https://github.com/the-factory-forge/forge-skills/blob/main/skills/release/SKILL.md)
to prepare the version in `package.json`, [release notes](docs/releases/), and a local
commit and annotated tag. [Release configuration](.release/config.json) keeps
these review files in source and enables direct GitHub publication after an
authorized `--push`; `--local` keeps preparation local. Inspect remote release history before publication; verified
tags and their full commit SHA identify published source. Releasing source does not
deploy or update customer websites.

The canonical [upstream promotion skill](.agents/skills/sync-to-forge-registry/SKILL.md)
is kept in this repository. Invoke `$sync-to-forge-registry` here to promote only the
improvement discussed in the current conversation. From a customer checkout, ask
the agent to read and use `forge-registry/.agents/skills/sync-to-forge-registry/SKILL.md`
at the actual local checkout path. This workflow needs no global skill installation.

For selected downstream updates, use
[$sync-from-forge-registry](.agents/skills/sync-from-forge-registry/SKILL.md).
Both sync procedures are maintained here and can be read from this checkout or
installed from this repository. Common maintenance lives in `forge-skills`:
[update-dependencies](https://github.com/the-factory-forge/forge-skills/blob/main/skills/update-dependencies/SKILL.md) and [release](https://github.com/the-factory-forge/forge-skills/blob/main/skills/release/SKILL.md).

## Context for contributors and AI

Start with [AGENTS.md](./AGENTS.md) for project boundaries, source locations, the extraction workflow, and current limitations. [CONTRIBUTING.md](./CONTRIBUTING.md) covers component conventions.

Use the [plugin index](docs/plugins.md) for integration guides, including
[Blogs](docs/blogs.md) and [Reservations](docs/reservations.md). Each guide and
its tests describe the behavior consumers can rely on. See the
[showroom guide](docs/showroom.md) for demos and
[shared contracts](docs/agent-workflow.md#shared-forge-contracts) for changes
that affect both registry source and hosts.

The attached sibling project `../tc-website` is a reference, a source of components for extraction, and a consumer of the shared intranet sidebar. It uses TanStack Start/Router, React, Tailwind CSS, and shadcn Base UI. Extract selected components into this registry with reusable props, theme tokens, and declared dependencies; keep website-specific content and integrations in the consuming project. Attaching it does not initiate further migrations.

## What is included

[Customer Support access](docs/corner-support.md) uses one dedicated GitHub App per
customer. Authentication and direct webhooks run in the customer's existing API;
no shared Support service is required.

- TanStack Start + Router, React 19, and Nitro showroom shell for previewing shared UI
- TypeScript strict with `@/components/*`, `@/components/pages/*`, `@/components/layouts/*`, and `@/components/utils/*` aliases for registry source files; `@/*` resolves showroom files
- Vite Plus 1.10.0 for linting and formatting, configured in `vite.config.ts`
- Tailwind CSS v4 global styles (`@theme inline`, `@utility`)
- shadcn/ui initialization config (`/components.json`)
- motion (animations)
- Registry manifest (`/registry/registry.json`) and generated shadcn catalog and item endpoints in `/public/r/`

## Installing from the registry

`pnpm registry:sync` uses the pinned official shadcn CLI to build the catalog (`public/r/registry.json`) and installable items (`public/r/{name}.json`):

```bash
shadcn build registry/registry.json --output public/r
```

The namespace example below currently uses development `main`. For a published
release, resolve its tag to the full SHA and substitute that SHA for the entire
`@forge` namespace below. Selecting a download URL does not establish the revision
installed in a customer site.

The source manifest declares file targets and `@forge/...` dependencies. Rendered components install directly under the consumer's configured components directory, page-building sections with `page-*` names under `components/pages/`, layouts under `components/layouts/`, and non-visual utilities under `components/utils/`. Source imports mirror those targets; shadcn resolves the consumer's configured aliases.

Add this namespace to the consuming project's existing `components.json`:

```json
{
  "registries": {
    "@forge": "https://raw.githubusercontent.com/the-factory-forge/forge-registry/main/public/r/{name}.json"
  }
}
```

From the initialized consumer project, search by task and preview the install. This booking example uses `jq` to read the item's `docs` field from shadcn's full JSON output.

```bash
pnpm dlx shadcn@4.24.1 search @forge --query booking --json
item_json=$(mktemp)
pnpm dlx shadcn@4.24.1 view @forge/reservations > "$item_json"
jq -r '.[].docs' "$item_json"
pnpm dlx shadcn@4.24.1 add @forge/reservations --dry-run
```

Install a named item once you have reviewed its requirements.

```bash
pnpm dlx shadcn@4.24.1 add @forge/intranet-sidebar
```

For local consumer installs, run `pnpm registry:sync` and `PORTLESS=0 pnpm dev` here. Temporarily set the consumer's `@forge` URL to `http://localhost:3000/r/{name}.json`, then run the same install command. The namespace routes both the requested item and its dependencies to the local server; no different build is needed. Restore the published URL before committing the consumer's configuration.

The [intranet sidebar guide](./docs/intranet-sidebar.md) covers props, toggles, Better Auth integration, and updating consumers. See the official [registry guide](https://ui.shadcn.com/docs/registry/getting-started) and [namespace configuration](https://ui.shadcn.com/docs/registry/namespace) for the distribution model.

After publishing changes to `main`, update the sidebar in `tc-website` with its consumer-owned command:

```bash
# In tc-website
pnpm registry:sidebar
```

This reruns shadcn with `--overwrite` for the sidebar and its registry dependencies. Shared fixes reach each website when it pulls the new source and deploys; they do not update running sites automatically. Keep site adapters outside registry-managed component paths, and review the update diff before deploying.

The legacy aggregate endpoint (`public/registry/registry.json`) and `registry:pull` workflow are retired. Consumers still using these must migrate to standard shadcn installs using `@forge`. The template installs the [FAQ and Contact pages](./docs/faq-contact.md) and [legal pages](./docs/legal-pages.md) through this namespace. Generating endpoints does not resolve missing imports, assets, or framework dependencies in unrelated items; review the limitations in [AGENTS.md](./AGENTS.md).

## Registry items

App-wide loading feedback uses [`loading-indicator`](./docs/loading-indicator.md),
with one bar beneath the navbar and a 300ms completion hold.

Icon-only actions use [`icon-tooltip`](./docs/icon-tooltip.md) for translated hover
and keyboard hints, with a [showroom example](https://registry.the-corner.swiss/icon-tooltip).

The source of truth for this inventory is `registry/registry.json`.

Internal i18n helpers, locale dictionaries, and their
providers live under `src/lib/`. Showroom controls live under
`src/showroom/`. Neither directory is published through the registry; consumers
supply their own translations and theme configuration.

### Libs

| Name                                                                            | Description                                                                               |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [`public-identifier`](registry/components/utils/public-identifier.ts)           | Published-record lookup by slug or UUID and canonical detail paths for Products and Blogs |
| `consent-analytics`                                                             | Consent-driven Google Analytics and Ads loading, event gating, and retry                  |
| `cn`                                                                            | Class-name utility (re-exports `cn`)                                                      |
| [optimistic-action](./docs/optimistic-actions.md)                               | TanStack Query mutations with temporary UI updates and rollback                           |
| [record-deletion](./docs/optimistic-actions.md#customers-and-projects-deletion) | Shared Customers/Projects confirmation, optimistic removal and focus recovery             |
| `table-styles`                                                                  | Shared layout classes for plugin tables                                                   |
| `section-variants`                                                              | Shared SectionVariant type and color map for themeable sections                           |
| `build-metadata`                                                                | Canonical, hreflang, Open Graph, Twitter cards                                            |
| `json-ld`                                                                       | Structured data for a local business, breadcrumb trail, FAQ or service                    |
| `privacy-content`                                                               | Reference privacy-policy content in fr/en/de/it for site adaptation                       |
| `footer-helpers`                                                                | Builds footer props from site data, including attribution defaults                        |

The `@forge/cn` helper re-exports [shadcn's `cn`](https://github.com/shadcn-ui/cn)
for Tailwind CSS 4 and requires Node.js 22 or later. Existing consumers keep their
helper imports when adopting the updated source. Remove `cnfast` only after all
host and installed registry helpers have migrated; installing this item does not
rewrite other helpers or remove the old dependency.

### UI Primitives

| Name                                             | Description                                                                         |
| ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| [image-crop](./docs/image-crop.md)               | Required crop confirmation and WebP preparation at host-supplied dimensions         |
| [tabs](./docs/tabs.md)                           | Underlined section links with optional counts and progress dots                     |
| [picker-dialog](./docs/native-select.md)         | Searchable choices and related forms in a modal                                     |
| [native-select](./docs/native-select.md)         | Native dropdown with consistent chevron spacing and standard form behavior          |
| [data-table](registry/components/data-table.tsx) | TanStack Table with custom row markup and host-supplied pages                       |
| [table-pagination](./docs/table-pagination.md)   | Shared table footer for numbered and cursor pagination                              |
| [status](./docs/status.md)                       | Status badges, numeric counts, progress dots and binary toggles                     |
| [table-search](./docs/table-search.md)           | Expanding search button and accent-insensitive row matching                         |
| [table-sort](./docs/plugins.md#table-sorting)    | Sortable column headers with an optional default and UUID fallback                  |
| `social-icons`                                   | Inline SVG icons: Instagram, Facebook, LinkedIn, YouTube                            |
| `accordion`                                      | Base UI accordion with a bundled animation stylesheet                               |
| `animations`                                     | FadeUp, FadeIn, ScaleIn, StaggerContainer, HeroAnimation, ImageReveal               |
| `reveal`                                         | Scroll-triggered fade-up for below-the-fold content with reduced-motion support     |
| [copy-email-button](./docs/copy-email-button.md) | Email copy icon with clipboard feedback                                             |
| `share-button`                                   | Web Share API + clipboard fallback                                                  |
| [section-anchor](./docs/section-anchor.md)       | Clickable titles with shareable section URLs                                        |
| `section-heading`                                | Eyebrow + title + subtitle, alignment and inverted variants                         |
| `image-with-fallback`                            | Image (shim) with error placeholder                                                 |
| `attachment-action`                              | File or audio button with a host-supplied action and optional description           |
| `attachment-crop`                                | [Select an area and draw red lines](./docs/supports.md#screenshot-editor)           |
| `attachments`                                    | Image card with library selection, inline alt text, download and lightbox preview   |
| `cta-button`                                     | CtaLink + CtaExternal, 4 variants, 2 sizes                                          |
| `breadcrumb`                                     | Semantic breadcrumb navigation                                                      |
| `dropdown-menu`                                  | Base UI dropdown menu                                                               |
| `sheet`                                          | Base UI slide-out panel (drawer)                                                    |
| `ui-shims`                                       | Framework shims: link/image/script/use-location (every site must install this item) |
| `newsletter`                                     | Email signup form                                                                   |
| `language-switcher`                              | Language selector dropdown                                                          |
| `manage-cookies-button`                          | Client-side button to reopen cookie banner                                          |

Use [AttachmentAction](registry/components/attachment-action.tsx) for a file
picker or audio action. Set `kind` to `file` or `audio` and pass native button
handlers for activation and drag and drop. The host owns upload and recording.
Verify keyboard activation and focus return from the picker.

The attachment card opens its selected image with **Click to enlarge**. Pass `previewImages` for an ordered gallery. Existing `@forge/lightbox` consumers can install `@forge/attachments` and import `Lightbox` from `@/components/attachments`.

For a filtered gallery, pass only the visible collection as `images` with stable
IDs and keep filtering and routing in the host. With controlled `selection`,
clear or replace the selected ID when it leaves the collection. Keep single-image
thumbnails usable without navigation arrows. Check [gallery navigation](tests/lightbox.browser.mjs)
and the installed host's filtered gallery separately, including wraparound,
horizontal swipes, failed images, Escape and focus return.

### Blocks (19)

| Name                                                  | Description                                                                                                 |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [page-faq](./docs/faq-contact.md)                     | Complete FAQ page with hero, category filters, and accessible answers                                       |
| [page-contact](./docs/faq-contact.md)                 | Complete Contact page with hero, details, hours, social links, and optional map                             |
| `cookie-banner`                                       | Accept or customize optional cookies, with saved consent and a host analytics callback                      |
| `navbar`                                              | Responsive, dropdowns, mobile Sheet menu, language switcher, CTA                                            |
| [subpage-sidebar](./docs/subpage-sidebar.md)          | Page-local nested navigation with a mobile drawer, reused by Drive                                          |
| [intranet-sidebar](./docs/intranet-sidebar.md)        | Customer branding, configurable nested navigation, user profile, and responsive built-in or external toggle |
| `footer`                                              | Multi-column with brand, contact, socials, legal links                                                      |
| `page-home-hero`                                      | Homepage introduction with a primary call to action and an optional background image                        |
| [page-hero](./docs/faq-contact.md#shared-page-header) | Shared FAQ and Contact header with breadcrumb, eyebrow, title, and subtitle                                 |
| `page-cta-band`                                       | Full-width CTA banner                                                                                       |
| `page-trust-section`                                  | Trust/expertise icon grid                                                                                   |
| `service-card`                                        | Service card with image, icon, hover effect                                                                 |
| `page-services-grid`                                  | Responsive grid of service cards                                                                            |
| `page-faq-list`                                       | Accordion FAQ with category filters                                                                         |
| `page-testimonials`                                   | Client testimonials                                                                                         |
| `page-method-steps`                                   | Numbered steps with connecting line                                                                         |
| `page-pricing-table`                                  | Dynamic pricing table                                                                                       |
| `page-contact-info`                                   | Contact details + hours + Google Maps embed                                                                 |
| [page-legal](./docs/legal-pages.md)                   | Prose layout for legal pages                                                                                |
| `page-not-found`                                      | Themed 404: optional logo, icon pastille, badge, dual CTAs, foot line, `ctaClassName`                       |

### Core

[Notifications](docs/notifications.md) includes device registration and queued delivery
(`@forge/notifications`), browser settings and encrypted delivery (`@forge/web-push`)
and Support activity (`@forge/supports-notifications`). [Preview the settings](https://registry.the-corner.swiss/notifications).

### Plugins

See the [plugin definition and guide](./docs/plugins.md) for each feature, its server companion and shared presentation rules.

| Name                                                          | Description                                                                                         |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [calendar](./docs/calendar.md)                                | Event schedules with year, month, week, day and list views                                          |
| [reservations / reservations-storage](./docs/reservations.md) | Guest appointments and overnight stays, staff calendars, private links, and SQLite persistence      |
| [blogs / blogs-storage](./docs/blogs.md)                      | Multilingual Markdown articles, categories, publishing, and optional S3/SQLite persistence          |
| [products / products-storage](./docs/products.md)             | Staff product management, publication and a public catalog with optional prices                     |
| [accounting / accounting-storage](./docs/accounting.md)       | Customer offers, invoices, payments and issued PDF delivery                                         |
| [menus / menus-storage](./docs/menus.md)                      | Restaurant menu, size prices, spice levels, staff editing, and typed Drizzle persistence            |
| [drive / drive-storage](./docs/drive.md)                      | Entity-scoped file browser and optional private S3/SQLite persistence                               |
| [projects / projects-storage](./docs/projects.md)             | Customer-owned projects, embeddable lists, creation, and Details/Drive sections                     |
| [customers / customers-storage](./docs/customers.md)          | Customer directory, About/Projects/Sync detail, and creation form with host-owned actions           |
| [auth](./docs/intranet-auth.md)                               | Account profile/security, sign-in/out, password recovery/change, access-denied page and auth layout |
| [supports / supports-storage](./docs/supports.md)             | Staff-shared website maintenance tickets, Markdown replies, private images and SQLite persistence   |
| [employees](./docs/intranet-auth.md)                          | Employee list, creation, editing, verification and account deletion                                 |
| [employees-server](./docs/intranet-auth.md)                   | Validated Better Auth employee operations behind host authentication                                |

Install with `pnpm dlx shadcn@4.24.1 add @forge/customers`. Open the [Customers demo](https://registry.the-corner.swiss/en/customers).

[Agents](./docs/agents.md) adds private operation-based staff chat through `@forge/agents` and `@forge/agents-server`. Separately installable server connectors reuse Blogs, Employees, Customers, Projects, Drive, Menus and Reservations; hosts supply their model runtime and approve each change.

Plugins install under `@components/plugins/{name}`; their supporting files ship together.

### Connectors

[Connectors](./docs/connectors.md) are optional source for one relationship,
with provider and host adapters. They appear under **Connector** in the showroom.

| Item                                                                  | Purpose                                                                      |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [customers-bexio / customers-bexio-server](./docs/customers-bexio.md) | Customer links, automatic sync, bulk import and recoverable account creation |
| [projects-drive](./docs/projects-drive.md)                            | Project-scoped Drive composition                                             |
| [supports-github / supports-github-server](./docs/supports-github.md) | Private issue delivery, replies, status and recovery for Supports            |

### Layouts

| Name                                                       | Description                                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `child-header`                                             | Detail page breadcrumbs and actions, with optional leading media, subtitle and trailing metadata |
| [content-sidebar-layout](./docs/content-sidebar-layout.md) | Content beside an optional sticky supporting panel, with persistent toolbar and mobile stacking  |
| `multilingual-layout`                                      | Pin one language and edit another translation beside it                                          |

### Intranet (1)

| Name             | Description                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| `intranet-shell` | Full internal layout composed from `intranet-sidebar`, with optional banner, topbar, and controls |

Use **intranet** for the full internal website layout. The
[intranet guide](./docs/intranet.md) covers the shell and host integration.
Open the [Intranet demo](https://registry.the-corner.swiss/en/intranet) or the
focused [Sidebar demo](https://registry.the-corner.swiss/en/intranet-sidebar).

```bash
pnpm dlx shadcn@4.24.1 add @forge/intranet-shell
```

The [cookie banner guide](./docs/cookie-banner.md) covers consent controls,
host analytics integration, and updating existing installations.

## Design system

The file `src/styles/globals.css` defines:

- **CSS variables**: `--primary`, `--secondary`, `--accent`, `--muted`, `--border`, `--input`, `--ring`, chart/sidebar colors, and `--dark`/`--dark-foreground`
- **Dark mode**: system preference by default; explicit `.light`/`.dark` preview modes take precedence
- **Custom utilities**: `container-premium` (responsive padding), `section-padding` (responsive vertical)
- **Fonts**: `font-sans` and `font-serif` (Montserrat by default)
- **Animation keyframes**: enter/exit with fade, zoom, and slide utilities

Components using `inverted` (e.g. `section-heading`) rely on `text-dark-foreground` and `font-serif`.

## Principles

1. **Props-driven UI**: site content and integration callbacks come via props; supporting utilities and reference content live in registry items
2. **Portable UI**: no `next/*` imports in shared UI (link/image/script/pathname go through the `ui-shims` item); Base UI primitives. Each consumer supplies its own dictionaries, locale routing, and theme configuration
3. **Server Components by default**: `"use client"` only when necessary
4. **No non-overridable hardcoded text**: all labels are props with English defaults
5. **a11y**: semantic HTML, aria-labels, keyboard nav, focus states

### Framework shims (ui-shims item)

The shared UI never imports `next/link`, `next/image`, `next/script` or `next/navigation`.
It imports `@/components/{link,image,script}` and `@/components/utils/use-location` instead — those files are
shipped by the `ui-shims` registry item. Consumers adapt them to their framework as needed:

| Shim              | Next.js site                                   | TanStack site                             |
| ----------------- | ---------------------------------------------- | ----------------------------------------- |
| `link.tsx`        | Adapt `next/link`                              | Adapt router Link, mapping `href` to `to` |
| `image.tsx`       | Adapt `next/image` as needed                   | Plain `<img>` or site image component     |
| `script.tsx`      | Adapt `next/script`, including the `code` prop | Site script/head handling                 |
| `use-location.ts` | Expose `next/navigation` usePathname           | Expose router `useLocation().pathname`    |

The shipped defaults are minimal (`<a>`, `<img>`, `<script>`, and a pathname snapshot). Consumers must include `ui-shims` when required and review them for their routing, image, and script needs. Preserve the exported names and props when adapting them; a direct framework re-export is not always compatible.

## Registry workflow

1. Create reusable source files under `/registry/components/*`, using `pages/` for page-building sections, `layouts/` for arranging other elements, `plugins/` for cohesive feature UI, and `utils/` for shared non-visual code.
2. Add corresponding registry items to `/registry/registry.json`.
3. Ensure each registry entry includes a unique `name`, a valid `type` (`registry:ui`, `registry:block`, etc.), explicit file targets, and `@forge/...` registry dependencies.
4. Run `pnpm format && pnpm lint:fix`, review automatic edits, then `pnpm registry:sync` to rebuild the shadcn catalog and items from the final source.
5. Run `pnpm registry:check`, `pnpm test`, `pnpm typecheck`, and `pnpm check`. The JSON check does not validate schema compliance or consumer installation; verify each changed item's files, imports, and dependencies too.
6. Stage the source and generated files together, then commit and push. The pre-commit hook runs `pnpm registry:sync` and blocks the commit if `public/r/` differs from the staged files or contains untracked files. Review the regenerated files, run `git add public/r`, and retry. Stage or stash all changes under `registry/` first so the build uses the source being committed.
7. Pull the changed item into each consumer and validate its integration. For the sidebar in `tc-website`, use `pnpm registry:sidebar`.

`pnpm install` enables the tracked hook through the `prepare` script. In an existing
checkout, run `pnpm prepare` once. This sets the repository's `core.hooksPath` to
`.githooks`. The hook reports failures in the commit output and never stages files
automatically. There is no CI auto-sync or bot commit. Installs with
`--ignore-scripts` skip hook setup.

## VPS showroom

The public showroom is hosted at [registry.the-corner.swiss](https://registry.the-corner.swiss/).

Deploy with the root `Dockerfile` and `docker-compose.prod.yml`, following the
[VPS deployment guide](./docs/deployment.md). Dokploy routes the public domain to
service `app` on container port `3000`. The image needs no database or auth
credentials; authentication screens use mock callbacks.

## Scripts

Vite Plus runs Oxlint and Oxfmt using `vite.config.ts`; linting includes type-aware
rules and type checking. TanStack Start uses Vite for development and builds, with Nitro serving the production output. Generated `public/r/` JSON is excluded from linting and formatting:
format source files first, then regenerate it with `pnpm registry:sync`.

`pnpm dev` uses [Portless](https://github.com/vercel-labs/portless) to serve the
showroom at `https://forge-registry.localhost` with its default proxy settings.
Linked Git worktrees receive a branch subdomain. The first run may prompt for
administrator access to trust its local certificate and start the HTTPS proxy.
See the [showroom guide](./docs/showroom.md#development-and-production) for setup,
direct Vite access, and browser test URLs.

```bash
pnpm dev              # Showroom through Portless
PORTLESS=0 pnpm dev    # Direct Vite server on localhost:3000
pnpm build            # Start + Nitro output in .output/
pnpm start            # Nitro server (PORT defaults to 3000)
pnpm lint             # vp lint (type-aware, with type checking)
pnpm lint:fix         # vp lint --fix
pnpm format           # vp fmt
pnpm format:check     # vp fmt --check
pnpm check            # vp check (format, lint, and type checks)
pnpm fix              # vp check --fix
pnpm test             # Navigation and registry regression tests
pnpm test:browser     # Browser regressions against a running showroom
pnpm test:deployment  # Production smoke check (TEST_BASE_URL, default port 3100)
pnpm typecheck        # tsc --noEmit
pnpm registry:check   # Parse source registry JSON (syntax only)
pnpm registry:sync    # Official shadcn catalog and item build
```

## Project structure

```
vite.config.ts
registry/
  components/
    *.tsx             # Rendered components
    layouts/          # Components whose purpose is arranging other elements
    plugins/          # Feature UI and its colocated supporting code
    utils/            # Non-visual helpers, data, hooks, providers, and styles
  registry.json       # Source manifest
src/
  routes/             # TanStack file routes and root shell
  lib/                # Internal i18n and providers and helpers
  showroom/           # Internal preview controls, theme control, and layout frame
  styles/globals.css  # Showroom design system
  router.tsx          # Fresh router per SSR request
  start.ts            # Showroom-only locale detection and redirect
  routeTree.gen.ts    # Generated route manifest (committed, not hand-edited)
public/
  r/
    registry.json     # shadcn catalog
    {name}.json       # Installable item endpoints
docs/
  intranet-sidebar.md
  intranet.md
```

## Adding a new component

See [CONTRIBUTING.md](./CONTRIBUTING.md) for conventions and component checklist.

## Transactional mailing

[`@forge/mailing`](docs/mailing.md) supplies shared React Email templates with HTML and plain-text output
and a separate server transport. Reservations uses it for default notifications;
authentication callbacks can reuse it with host-owned branding and configuration.
