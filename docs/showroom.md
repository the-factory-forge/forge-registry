# Showroom architecture

The showroom uses TanStack Start and Router, React, Vite+, Tailwind's Vite plugin,
and Nitro. Its framework foundation was adapted directly from Cove under the
Unlicense and reconciled through
[revision ebd3e81](https://github.com/mugnavo/cove/tree/ebd3e81a9fa91ba2f4c040012e3f3925352c16bf).
The application keeps its own dependencies and configuration. Cove provides the
upstream reference for selective foundation updates.

There is no import, workspace link, or build dependency on `forge-template` or
`tc-website`. Both can consume generated registry source without a circular
dependency. Future framework updates belong here and can be reviewed against
upstream Cove independently of those consumers.

The [WebMCP guide](./webmcp.md#test-the-plugin-previews-without-ai) lists native
plugin checks and the separate `pnpm demo:mcp` local protocol fixture.

## Boundaries

- `registry/` contains portable source and its shadcn manifest. Neither Start nor
  Next.js is required by its UI items. The default Link/Image/Script/location
  shims remain framework independent.
- `src/routes/` contains file routes. `__root.tsx` owns the document, metadata,
  stylesheet, shared header, and not-found view. `index.tsx` contains the showroom
  example directory for composed components, page sections, layouts and plugins.
  Keep basic controls and feedback helpers out of this list; link their demos
  from documentation or parent examples.
- Group related pages in feature folders as their routes change. For example,
  `src/routes/_reservations/route.tsx` shares the preview provider across booking,
  guest management and administration. Standalone demos can stay flat.
- `src/router.tsx` creates a router per request. The Start Vite plugin generates
  `src/routeTree.gen.ts`; commit that generated file after route changes so a fresh
  checkout can typecheck before starting Vite. Do not edit it manually.
- `src/showroom/routing.tsx` adapts the published `href` contract to TanStack
  navigation, including search parameters and hashes. It is never distributed.
  Its `useShowroomEditorGuard` owns the shared Blog/Menu router blocking policy;
  each editor retains its save/discard flow and native unload protection.
- Pathless `_plugins` and `_blogs` routes retain mock providers across their child
  pages. Customers/projects/Drive share their in-memory records; blogs retain
  publications when switching between administration, public pages, and languages.
  Reloading resets demo data, as before.
- `src/start.ts` applies locale redirects to unlocalized demo routes. Existing
  `NEXT_LOCALE` cookies remain readable; new cookies use `FORGE_LOCALE`. Registry
  JSON, static assets, the homepage, newsletter, and cookie banner bypass this
  redirect. Unknown routes return a real 404 with a link to the directory.
- `public/r/` still contains official `shadcn build` output. Its `/r/{name}.json`
  URLs and every existing demo URL are unchanged. Icons now live in `public/`.

The migration adopts Cove's routing and build foundation. The showroom's existing
mock providers do not need Cove's authentication, application database, query
cache, environment manager, or logging services. Storage companion integration
harnesses remain separate from the showroom.

## Updating from Cove

Use the shared [sync-template skill](https://github.com/the-factory-forge/forge-skills/blob/main/skills/sync-template/SKILL.md)
and [project config](../.sync-template/config.json) for the next comparison. The
[HTML report](../.sync-template/report.html) records differences, exclusions and
history, including the original `.cove.jsonc` marker. Cove remains the direct parent.

1. Compare that revision with a fixed Cove commit and review its dependency,
   configuration and source changes. Record adoption, exclusions and pending
   checks in this registry’s template sync records.
2. Adopt compatible foundation updates here. For Vite+ major upgrades, run the
   target version's migrator before manually changing toolchain dependencies.
   Preserve lint rules, aliases, generated-file exclusions and the Node test
   runner. Update the pnpm pin in both `package.json` and `Dockerfile`.
3. Keep mock authentication and data providers, showroom routes, themes,
   translations, framework shims, Portless and Nitro deployment. Exclude Cove's
   live auth, application database, TanStack Query integration, Varlock, logging,
   React Compiler, devtools and test-runner conversion. Better Auth and Drizzle
   remain dependencies for published server companions, independently of Cove.
4. Update affected registry dependency declarations and regenerate `public/r/`
   through `pnpm registry:sync`. Validate a clean consumer installation as well
   as the showroom, production server, Portless and relevant storage suites.
5. After successful reconciliation and verification, advance the config’s
   `lastReconciled` revision and refresh the HTML report. Partial or failed work
   keeps the previous baseline and records outstanding work.

Vite+ 1.10 pins its Vite core alias through the pnpm catalog. Its own Vitest 5
dependency does not replace the repository's Node tests. Better Auth 1.7.30
supports Vitest 5, so its optional test-utilities peer no longer needs an exclusion.

TypeScript 7 supplies the native `tsc` check. The Drive integration test uses
Node's `stripTypeScriptTypes` to serve its browser modules because TypeScript 7
no longer supplies the JavaScript compiler API. Tailwind's updated default font
does not replace the explicit font families in `src/styles/globals.css`.

## Development and production

Use Node `^24.11.0 || >=26.0.0` and pnpm 12.8.1, as pinned in `package.json`.
Docker builds and runs the showroom on Node 26. CI and development types target Node 24.

```sh
pnpm install --frozen-lockfile
pnpm dev                        # https://forge-registry.localhost
PORTLESS=0 pnpm dev              # direct Vite, port 3000 or the next free port
PORTLESS=0 pnpm dev --port 3010   # direct Vite on a chosen port
pnpm build                      # .output/public and .output/server
PORT=3100 pnpm start             # standalone Nitro Node server
TEST_BASE_URL=http://127.0.0.1:3100 pnpm test:browser
```

[Portless](https://github.com/vercel-labs/portless) is pinned as a development
dependency. It starts a shared local proxy, assigns Vite a free port, and forwards
WebSocket connections for hot reload. `portless run` infers `forge-registry` from
the package name and prefixes it with the branch name in linked Git worktrees.
Use the URL printed by `pnpm dev` if your proxy uses custom settings.

With default settings, the first interactive run may request administrator access
to trust a local certificate and bind HTTPS port 443. Start it from a terminal
for that setup. To run without certificate setup or privileged ports:

```sh
PORTLESS_HTTPS=0 PORTLESS_PORT=1355 PORTLESS_SYNC_HOSTS=0 pnpm dev
# http://forge-registry.localhost:1355 in browsers that resolve .localhost
```

For browser tests, start the showroom with `PORTLESS=0 pnpm dev` and set
`TEST_BASE_URL` in another terminal:

```sh
TEST_BASE_URL=http://127.0.0.1:3000 pnpm test:browser
```

Use `PORTLESS=0 pnpm dev` for direct HTTP access, including local shadcn installs.
Run `pnpm exec portless proxy stop` when you want to stop the shared proxy.

Deploy the complete `.output/` directory and run `node .output/server/index.mjs`.
The hosting environment can set `PORT` and `HOST`. The previous `.next/` artifact
and `next start` command no longer apply. The showroom pins Nitro 3.0.261211-rc
in `package.json` and uses the `node-server` preset in `vite.config.ts`. When
upgrading Nitro, run `pnpm test:deployment` against both the standalone server
and the Docker image.

The [VPS deployment guide](./deployment.md) covers the standalone Docker image
and Dokploy configuration. It follows the template's deployment conventions
without adding an application dependency on the template or requiring live auth.

Run `pnpm format && pnpm lint:fix`, inspect their changes, then
`pnpm registry:sync`, `pnpm registry:check`, `pnpm test`, `pnpm typecheck`,
`pnpm check`, and `pnpm build`. Run browser regressions against the build when
changing routes, adapters, providers, or the shell. Tests include locale redirects,
SSR, registry delivery, navigation/state retention, and theme behavior.

Published source changes still require reviewed shadcn updates in consuming sites.
Changing this showroom's framework does not change those sites' framework or
automatically update their installed components.

## Showroom SEO

Each page route defines its own title and description through TanStack Router's
`head` callback. Splat routes select descriptions using their route parameters;
legal pages use loader data. `src/showroom/seo.ts` formats canonical URLs and
Open Graph and Twitter metadata for `https://registry.the-corner.swiss`. The root
route owns document assets and fallback metadata for missing pages.

Social and chat previews share `public/social-preview.png`, a 1200 × 630 crop of
the supplied Corner pattern on an opaque white background. The metadata includes
the absolute image URL, dimensions and alternative text, with a large Twitter card.

Descriptions use English, matching the showroom navigation, and identify the
content as component demos. Locale prefixes select
demo translations; sample company details and legal text are not showroom facts.

Canonical URLs omit search parameters and trailing slashes. The localized `/login`
page is the authentication example's canonical URL. Sample record details, editing
flows, and missing pages use `noindex, follow` and omit canonical links.

`/sitemap.xml` lists the homepage and demos from `src/showroom/examples.ts`, expanding
localized examples across the supported languages. It uses the same canonical origin
as page metadata, excludes the login preview and contains no sample record or editor URLs.
`/robots.txt` advertises this dynamically generated sitemap for crawlers and Search Console.

This configuration stays under `src/` and is never registered or imported by
portable components. Consuming projects own their page descriptions, domains,
indexing decisions, and social metadata.

## Site cookie preferences

The root shell mounts the existing CookieBanner with a separate
`forge-registry-cookie-consent` storage key and a footer Cookie settings action.
The `/cookie-banner` component demo keeps its own banner and simulated consent.
Entering or leaving it reloads the document so its simulated Google queue never
reaches a real tag. It cannot grant consent for the showroom. Only statistics are
offered, with marketing disabled. `SiteConsent` connects the existing consent analytics loader
to the Registry Website stream `G-BW401E4QH9` (GA4 property `565838655`). No Google
tag is fetched before statistics consent. Refusal or withdrawal disables this
destination, including while visiting the simulated cookie-banner demo. Loading
failures leave the site usable; saving preferences again retries the tag.

TanStack captures the browser History methods before the consent-loaded Google
tag can observe navigation. The host therefore disables the initial automatic
pageview and sends one `page_view` per visited pathname after consent and route
rendering, excluding the cookie demo, query strings and fragments. Verify that initial and client-side
navigation, including Back and Forward, each emit one pageview with the rendered
page title when upgrading the router or Google setup. The stream's Enhanced
Measurement page-change option is enabled as checked on 2026-11-26.
This is showroom host wiring, not a registry item or a change to customer sites.
Check the deployed site and GA4 Realtime separately after deployment; pushing a
branch does not validate receipt.

## Registry search

The shared header opens a search dialog from every showroom page, using its search
button, **⌘K** on macOS, or **Ctrl+K** on Windows/Linux. Search matches every typed
word against example titles, descriptions, categories, tags and keywords. Results
show their category and description and link to the same demos as the homepage.
Arrow keys move between the input and result links; Enter opens a result, and
Escape or the close button dismisses the dialog and restores focus.

`src/showroom/examples.ts` owns the catalog shared by the directory and dialog.
Keep new examples there. Search is showroom-only and uses the existing Base UI
dialog, with no search service or distributed registry item. The dialog query is
temporary and clears on close; it does not change the current page's URL filters
or unsaved inputs. Homepage filters remain URL-owned.

## Shared loading feedback

The root shell mounts one `LoadingProvider` and a `LoadingIndicator` directly below
the 56px navbar. Plugin loading states and router navigation share this indicator.
It appears immediately, stays visible for overlapping requests, and hides 300ms
after the last activity finishes. New activity cancels that hide; unmounting a
source releases it. The bar overlays the page without shifting content or blocking
interaction and respects reduced motion. See [the portable loading component](./loading-indicator.md).

## Device previews

The shared navbar offers one icon button that cycles Small (390px) → Medium
(768px) → Big (100% available width) → Small at screen widths of 640px and above.
Its icon shows the current size; its accessible name and tooltip describe the
current size and the next action. Big is the default. The button sits immediately
to the right of the theme control; only Small and Medium use the filled active
style. Below 640px the control is hidden; the page never exceeds the screen width.

Clicking the button changes `--showroom-device-width`, used as `max-width` on
`.showroom-content`. The navbar keeps its normal width. The showroom's settings
layout uses container queries to fit the available content width. Component media
queries, viewport units and portaled dialogs still use the real browser viewport;
these sizes are width constraints, not emulated devices.

Demos render directly in the main document. Resizing preserves the mounted page,
sample-data edits, unsaved drafts and settings without navigation or new history
entries. Browser Back/Forward work normally. The width persists across client-side
navigation and reloads. Returning to Big clears the saved width. Reloading resets sample data.

## Section links

Click a main-page section H2 or focus its link and press Enter to copy the full URL.
Titles inside homepage cards follow the card’s link to its example page; they do not copy section links.
Success-colored “copied” text appears beside the title, fading in with a short
slide from the left and reversing after three seconds. Repeating the action
restarts the timer; reduced motion keeps only the fade. A live region announces
success, while failures retain an error toast. The fragment keeps the current path and query.
Opening the link or reloading scrolls to the heading once its content loads.

The preview frame reuses stable authored IDs and assigns title-based fragments
to other headings. Headings with the same title get numbered suffixes. Main content
inside a tab uses the same links, including the blog editor’s Post settings and
the Account security sections. Their URLs preserve the selected tab. Dialogs,
sidebars, preview controls and unsaved preview content keep their own interactions.
For a demo that displays an unsaved step in the main content, apply
`showroom-transient-content` to that region.

## Shared preview frame

Every demo uses `ShowroomPreview`. Supply `controls` and `navigation` as React
content; the frame places them in a right sidebar on desktop
and above the preview below 64rem. An icon-only Settings button beside
Preview controls shows or hides the panel content. CSS starts the panel closed
below 40rem and open on larger screens, including on reload. Hiding the panel
preserves its values and leaves the gear available to reopen it. Manual changes
apply to the current preview. Demos without settings omit the button and keep
the full width.

Each plugin or page supplies its own preview navigation. Use the showroom header
to move between unrelated examples.

Plugin previews with public and administrative destinations use
`PreviewNavigationSections`. Screen readers identify the groups as **Public** and
**Admin**. Only destination links appear in the navigation. Name each link after
the rendered element, such as **Cards**, **Table**, **Categories**, **Calendar**,
or **Settings**.

Demo state and callbacks
stay beside their examples. The shared header has a single sun/moon icon button
that toggles Light/Dark mode. It also provides the first keyboard stop,
**Skip to preview**. Activating it focuses the preview and
preserves the current URL/hash, including the intranet demo's navigation.

Use `ShowroomIntro` for a demo's own title and short instructions. Pages that
already provide a heading retain it without an extra showroom heading. Supply
`notice` for demo-specific limitations below the controls. Auth and newsletter
explain their simulated submissions.
Use **Simulate action failures** for repeatable mutation failures and retain
specific labels for one-time upload, loading, or sign-out failures.

Showroom introductions and controls use English sentence case. Related preview
links retain the selected locale. Examples share Acme workspace branding and
consistent people/project names where they represent the same records; specialized
booking, restaurant, and public-page content retains its own meaning.

The Blogs, Menus, Products and Reservations demos offer **Language** in the
Preview controls sidebar. It shows the destination language and switches
between English and French in one click. On a public article, the toggle is
available when the other language is published and uses that translation's slug.
The Products catalog and detail pages display saved translations when available.
Switching preserves the query, hash and in-memory demo state. Editor navigation
guards run before the new locale is saved in `FORGE_LOCALE`.

The showroom defaults to Light and stores Dark under
`forge:showroom:appearance:theme`. Selecting Light removes the key. It applies that choice before paint, across routes and tabs,
and to dialogs portaled to the document body. There is no System or Font control.
The removed font provider/presets were private showroom code; the default CSS font
stacks and portable components' typography remain intact.

Use the standard frame for directories and plugin pages, `width="narrow"` for
small examples, and `width="full"` for complete application layouts that supply
their own main landmark. The frame owns gutters, maximum width, and viewport
height. Existing registry page components accept `className="showroom-page"` to
let the host frame control their outer spacing; their installed defaults remain
unchanged. Full-height layouts can use `showroom-fill`, which also sizes nested
`min-h-svh` panels to the available preview height. This override stays in the
showroom stylesheet; installed components retain their full viewport height.
Intranet content uses `showroom-inset` and its custom sticky toolbar uses
`showroom-sticky`.

The shared stylesheet defines the header height once. The desktop settings sidebar
stays below the header, occupies its own grid column, and scrolls independently
when needed. When collapsed, its column shrinks to the gear button and padding.
Standard and narrow previews center within the whole showroom content container
when space permits, matching the header in Big mode. As space tightens, they stop
at the settings column without overlapping it or shrinking below the available
preview width. Full application previews continue to fill the remaining column.
Expanded settings use normal page flow above the preview on smaller screens.
Below 40rem, the collapsed gear floats at the right of the preview’s first row,
so it can sit beside a back link without adding a separate row or covering content.
Full application previews clear the gear to preserve their own full-width layouts.
Preview height and intranet offsets depend only on the header; no JavaScript
measurement is needed. Do not repeat viewport math, header offsets, or per-demo
theme effects in route files. Keep content free to grow and scroll when it needs
more room than the available viewport.

## Next refactors identified

1. **Ship required layout utilities.** Navbar, footer, cookie banner, and many
   `page-*` items reference `container-premium` or `section-padding`, currently
   defined only in the showroom stylesheet. A small registry stylesheet dependency
   would make consumer sizing reliable without copying this application's CSS.
2. **Extract only the repeated plugin UI primitives.** Customers, projects,
   blogs, and Drive duplicate button/input/card/confirmation presentation; projects
   also imports customer UI internals. A neutral registry UI item could keep those
   consistent. Keep each plugin's mutation, retry, and permission logic separate:
   blogs and Drive have different persistence guarantees.
3. **Expand preview coverage.** Ten homepage demonstrations cover the feature
   plugins and a few layouts, while the registry ships fifty items. Add grouped
   examples for existing page sections and primitive controls so shared CSS changes
   can be checked in light/dark, narrow layouts, and keyboard flows.

## Connector examples

The directory and global search include a **Connector** category.
`/connectors/customers-bexio` and `/connectors/projects-drive` compose existing
plugins with mock adapters. Their **Adapters and installation** sections name
the contracts and link setup guides. Searches and folder navigation are URL-owned;
read-only and failure controls stay local to the preview. No live services or
credentials are used. The Bexio example includes bulk import and automatic sync
after saving About, including a warning when the provider fails after the save.
See [connectors](./connectors.md).

## Agents example

`/{locale}/agents` uses a deterministic browser-only mock with sample records.
Operation and conversation selection are validated URL state. Saved chats and
private demo attachments survive reload in the current browser session; no model,
production data or live plugin service is connected. Controls simulate transport
failure and read-only tools. The example includes the seven plugin operations and
one neutral host-defined workflow. Select **All domains** and send `list` to see
sample records from all seven plugins in one conversation. To update a sample
record, start a conversation in its plugin. Header Settings demonstrates the
website model connection using only the sample key `demo`. It persists provider/model metadata
and names the chosen sample model in subsequent scripted replies. Real API keys
are rejected and no provider requests are made. Read-only preview hides Settings. See [Agents integration](./agents.md) for the
server runtime, approval, persistence and storage contracts.
