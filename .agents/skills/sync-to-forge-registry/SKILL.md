---
name: sync-to-forge-registry
description: Promote only a customer improvement identified in the current conversation upstream into forge-registry. Use when asked to bring a discussed site change back to shared source, not to pull registry updates into a site or synchronize accumulated customer differences.
metadata:
  author: The Corner Factory SA <support@the-corner.swiss>
---

# Promote a discussed site change to Factory Registry

Implement the discussed improvement against current registry source and identify
affected consumers. `$sync-to-forge-registry` keeps its upstream meaning; downstream
updates use the registry-owned
[`sync-from-forge-registry`](../sync-from-forge-registry/SKILL.md) skill. The canonical source
of this skill is `forge-registry/.agents/skills/sync-to-forge-registry/`.

## Bound the requested improvement

Derive scope from the current conversation: state the intended behavior and one
focused acceptance check before editing. Reuse the user's existing scope decision
and authorization for the normal reversible promotion work; this is not a second
approval gate. If the behavior or shared ownership is materially ambiguous, ask
only for the missing scope and continue independent work.

Treat a customer diff as evidence, not the unit of promotion. Isolate interleaved
unrelated edits even within one line, hunk, file or commit. Carry only the behavior
and minimal supporting dependencies needed for its acceptance check. A discussed
button position, for example, does not authorize its surrounding customer layout,
branding or business rules. Do not copy the whole file, accumulated divergence,
all dirty files or a commit containing unrelated work.

## Trace ownership before editing

Locate the source site and registry by their verified paths or remotes. Read their
agent instructions, the affected item's guide, implementation and focused tests.
Check the [shared Forge contracts](https://github.com/the-factory-forge/home/blob/main/docs/contracts.md)
when the change affects distribution, host integration or UI across repositories.

Inspect staged, unstaged and untracked changes. Follow the
registry's isolated-worktree and transfer procedure, recording any copied baseline.

Trace the page's imports through local wrappers, installed source, `components.json`
and `tsconfig.json` to `registry/registry.json`. Record the owning item IDs, source
files, declared install targets and actual site locations, including relocated
`src/intranet/` files. Use a proven installed baseline, including transformations,
to distinguish upstream source from customer changes when available. A recorded
SHA is useful only within its verified scope; the namespace URL is not a baseline.
If the base is absent or mixed, port the requested behavior through targeted
inspection and record that uncertainty. Do not classify all divergence as reusable
or manufacture a full baseline to proceed.

Separate the correction from customer copy, themes, routes, fields, auth, storage
and business rules. A page-only adaptation stays local; optional props alone do
not make a customer workflow shared. If current registry behavior already satisfies
the scoped acceptance check, report that evidence instead of copying older code.

## Find consumers

Trace the changed files to every owning manifest item and follow reverse
`registryDependencies`, including server companions. In the originating site and
other checkouts covered by the request, verify usage through imports, routes and
server wiring, including relocated and standalone copies. Read that site's
`docs/registry-sync.md` and `.sync-template/config.json` for its own adaptations.
Include the template separately when relevant. Report other affected items and
unknown consumer reach in the handoff. Keep each site's evidence in that site.

## Promote and reconcile

Implement the smallest reusable delta against the current registry source,
preserving newer registry behavior and the site's unrelated adaptations. Keep
framework integration in shims or host callbacks and shared styles in semantic
tokens. Review each changed line against the scoped behavior, including necessary
supporting changes; retain newer fixes and APIs even when the customer predates
them. Update affected callers, labels, examples, docs and focused tests. Maintain
public APIs unless the requested change includes an intentional migration.

Declare every shipped file, package and registry dependency in
`registry/registry.json`. Format source, then generate `public/r/` with the
repository's `registry:sync` script; never patch generated JSON. Use the actual
package scripts (`vpr` where configured), not retired `registry:pull` commands.
Document registry behavior and migrations in the owning integration guide.
Update the relevant contract in Forge home only if shared expectations change.
Keep customer-only decisions in the site.

Verify distribution through a real shadcn install of the affected named items.
For unpublished changes, serve local generated output and temporarily point the
consumer's entire `@forge` namespace to its `/r/{name}.json` so dependencies also
resolve locally. Use the host's designated test port, leave other servers alone,
and restore the exact previous namespace/configuration even if the install fails.

Use a disposable consumer to verify distribution without refreshing the customer.
Reconcile the originating site only when necessary for the discussed improvement
and within the authorized scope. It may already contain the intended behavior;
then no forward sync is required. If changes are necessary, limit them to that
behavior and its required integration, preserving paths/imports, translations,
permissions, storage and migration history. Do not pull unrelated registry updates
into the originating site as a consequence of this promotion.

## Verify and record

Run the scoped acceptance check and registry's required checks, plus the
originating site's checks and affected journey if its source changed. A showroom
preview or `registry:check` alone does not prove consumer installation. For visual
changes check relevant narrow/wide, theme, keyboard and error states.

When an authorized site adopts the change, record its source revision, scope,
installed paths, checks and remaining work in its own registry sync notes. Keep
decisions a later foundation or registry sync must preserve in its
`.sync-template/config.json` deviations, referencing the site evidence. Update an
existing decision for the same behavior. Keep records for other sites out of this
checkout. A partial adoption proves only the checked scope. Report potential
downstream follow-ups in the handoff and keep deployment separately verified.

Finish with the requested behavior and acceptance result, shared items changed,
the origin site's preserved adaptations,
actual checks, and remaining consumers and reasons. State whether source is
unpublished/uncommitted and whether any deployment happened. Follow repository
instructions for transferring the task diff and cleaning up its worktree.
