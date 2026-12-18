# Project context for AI contributors

This repository owns reusable registry source, plugin behavior and the showroom.
Consumers receive source they can adapt; this is not a runtime npm library.
Read [README.md](README.md) for setup and distribution and [GLOSSARY.md](GLOSSARY.md)
for domain terms. `registry/registry.json` owns shipped items and dependencies;
`package.json`, `vite.config.ts` and `tsconfig.json` own tooling and aliases.

## Changelog

Read [Unreleased](CHANGELOG.md#unreleased) before starting work. Follow the linked
release notes for earlier changes relevant to the task.

In the same diff, add or revise a short Unreleased bullet for each meaningful
change to behavior, public APIs, host setup or contributor workflows. Name the
affected area, describe the change and flag any required migration. Skip formatting
and test-only changes. Preserve entries from other tasks.

When preparing a stable release, verify the entries against the diff since the
previous stable tag. Summarize included changes in `docs/releases/v<version>.md`,
link those notes under Releases and remove only the included entries. Keep the
Unreleased heading for the next change.

## Git worktree workflow

Before changing any file, including documentation, follow the
[isolated worktree procedure](docs/agent-workflow.md#git-worktree-workflow).
Reuse a worktree dedicated to the task. Transfer only the task's verified diff
back to the original checkout, leave it uncommitted and preserve existing edits.
Remove the worktree only after verification; keep it if transfer is blocked.
Push only when explicitly requested. These rules also apply to delegated agents.

## Before creating a registry item

For every new component, connector, layout, page or plugin, check the following
before implementation.

1. Search `registry/registry.json` and `registry/components/` by purpose as well
   as name. Inspect likely matches and their callers. Reuse, compose or extend
   an existing item when it covers the requested behavior.
2. Check whether an existing [connector](docs/connectors.md) supports the
   requested workflow. If a new connector would help, name the plugin and the
   other plugin, library or service it would connect, and explain the use case.
3. Consider whether customers could use or install parts of the request
   independently. Split out a part when it has a concrete use case of its own,
   such as a layout shared by two pages or a connector installed separately.

## Barebones scope and confirmation

Everything added to this library must be **barebones**: the smallest complete
capability that most customer websites using that feature are likely to need.
Apply this rule to components, plugins, helpers, configuration and showroom
examples. Preserve validation, authorization, accessibility and failure recovery.
Use neutral sample content and existing defaults. Do not add brand presets or
brand selectors; customer identity and styling belong in the consuming website.
Site-specific fields, assignment rules, integrations and workflows belong there
too. Props and feature flags alone do not make an addition broadly useful.
Customers select optional capabilities by installing or removing their source and
host wiring; follow [capability installation](https://github.com/the-factory-forge/home/blob/main/specs/openspec/specs/host-integration/spec.md#requirement-optional-capabilities-through-installation)
when considering runtime enable/disable flags.

Before implementing an addition, identify its common customer use case. If it
goes beyond barebones scope, or that boundary is unclear, tell the user exactly
what exceeds the baseline, why it is proposed, and the smallest alternative
(including keeping it in the host). **Wait for explicit user confirmation before
implementing that part.** A general request to improve or extend a feature is
not confirmation of the exception. Reuse an explicit scope decision already
made in the task; continue independent, authorized work while awaiting a decision.

## Redirects

Before implementing a redirect, ask the user whether it is needed and wait for
explicit confirmation. An explicit request for the redirect counts as
confirmation. This applies when moving, renaming, or removing a route.

## Shared Forge specifications

Start with the affected registry item, its guide and its local requirements.
For changes to a contract shared with a host, follow the
[specification guide](docs/agent-workflow.md#shared-forge-specifications).
Record customer adoption and durable sync decisions in the customer's repository.
Keep one owning change root.

## Task guides

When changing stored values or reviewing a compatibility layer, follow
[migrations and compatibility](CONTRIBUTING.md#migrations-and-compatibility).

Keep each plugin’s usage rules and interaction defaults in its own `AGENTS.md`.
When adding or changing a content sidebar, follow the [layout guidance](registry/components/layouts/content-sidebar-layout/AGENTS.md).

| Task                                              | Read before editing                                                                                                                                                                                                                                                      |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reusable source or components                     | [CONTRIBUTING.md](CONTRIBUTING.md), the affected item and its imports/consumers; preserve names and public props unless a breaking change is requested                                                                                                                   |
| Plugin or connector behavior                      | [Plugin maintenance](registry/components/plugins/AGENTS.md), the affected plugin's `AGENTS.md` and its linked requirements/integration guide                                                                                                                             |
| UI, theme, layout or accessibility                | [DESIGN.md](DESIGN.md), contribution conventions and shared [UI contracts](https://github.com/the-factory-forge/home/blob/main/specs/openspec/specs/shared-ui/spec.md)                                                                                                   |
| Filters, search, sorting, pagination or calendars | [ADR-0008](https://github.com/the-factory-forge/home/blob/main/specs/concepts/adr/0008-url-owned-filters-and-view-state.md); portable controls expose values/callbacks, host adapters bind URL state; verify reload and Back/Forward                                     |
| Storage operations or adoption                    | [Scoped storage contract](https://github.com/the-factory-forge/home/blob/main/specs/openspec/specs/host-integration/spec.md#requirement-site-and-plugin-scoped-object-storage); verify callers/fixtures and keep deployed-object migration separate from source adoption |
| Showroom previews or homepage                     | [Showroom guide](docs/showroom.md) and [component checklist](CONTRIBUTING.md#component-checklist)                                                                                                                                                                        |
| Shell or sidebar integration                      | [Intranet](docs/intranet.md) and [sidebar](docs/intranet-sidebar.md)                                                                                                                                                                                                     |
| Extracting TC components                          | [Extraction workflow](docs/agent-workflow.md#extracting-a-component-from-tc-website)                                                                                                                                                                                     |
| Adding a plugin                                   | [TC listing requirement](docs/agent-workflow.md#tc-intranet-plugin-listing)                                                                                                                                                                                              |
| Distribution or consumer adoption                 | [Distribution and validation](docs/agent-workflow.md#distribution-and-validation)                                                                                                                                                                                        |
| Releases or maintenance                           | [Provider procedures](docs/agent-workflow.md#releases-and-source-maintenance) and [.release/config.json](.release/config.json)                                                                                                                                           |

The showroom follows Cove directly; keep its foundation independent of
`forge-template`. Customer branding, data and adapters stay in the host. Shared
UI must ship its own dependencies and use framework shims; a working showroom
alone does not prove consumer portability. Treat [MECHANICS.md](MECHANICS.md) as
historical context to verify, not an instruction to fix every recorded gap.

Prefer a short verb when the heading makes the target clear. In the Products
table, label the plus action **Create**. Follow the [action label guidance](DESIGN.md#action-labels)
when several actions could share the same verb.

Use the semantic `destructive` color for every enabled delete, remove or other
destructive action, including icon-only triggers, menu items and confirmation
buttons. Reuse `destructiveActionClass` from `@forge/destructive-action` for
buttons, or the destructive menu variant. Verify the color at rest, on hover
and on keyboard focus. Keep disabled table actions neutral.

Follow [plugin placement](docs/intranet-sidebar.md#plugin-placement) when wiring
intranet navigation. When adding a plugin destination, update that table, the
[intranet demo](src/routes/$locale.intranet.tsx) and its [browser test](tests/showroom.browser.mjs) together.

## Inclusive language

Use gender-neutral wording for people in French and German, including plugin
names, roles, messages and accessible labels. Use the middle dot (point médian,
`·`, U+00B7) for gendered forms, including articles and agreement where needed.
Write `un·e employé·e`, `les employé·e·s`, `Mitarbeiter·in` and `Mitarbeiter·innen`.
Keep naturally neutral terms such as `personnel` and `Mitarbeitende`. Keep keys,
identifiers and URLs unchanged.

## Editing defaults

Use a modal when a select becomes complex, such as when users can search,
select multiple items and create options in the same picker.

Use inline editing with optimistic UI for new or changed editable interfaces. Follow [DESIGN.md](DESIGN.md#editing-and-save-feedback) and [optimistic actions](docs/optimistic-actions.md): preserve drafts and stale-write checks, expose save/retry feedback, and keep authoritative or destructive effects server-confirmed. This default does not require unrelated interface rewrites.

## Progressive loading

For every asynchronous screen, follow [progressive loading](docs/loading-indicator.md#progressive-loading): render known structure and labels immediately, keep permitted navigation usable, and use a gray loading status with placeholders only for unknown data. Preserve authorization and loaded content during refreshes.

## Validation

Follow [CONTRIBUTING.md](CONTRIBUTING.md#formatting-and-validation) for implementation
checks and [distribution checks](docs/agent-workflow.md#distribution-and-validation)
when shipped source changes. Documentation changes need formatting, diff and
factual/link review. Report actual checks and remaining consumer work.
