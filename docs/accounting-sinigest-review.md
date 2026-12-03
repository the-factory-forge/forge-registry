# Accounting / SiniGest review record

This document records the reviewed Registry scope, its validation and the consumer
handoff. It is an integration record, not an Accounting usage guide or a source of
SiniGest business rules. The public contracts live in [Accounting](accounting.md),
[Swiss QR](accounting-swiss-qr.md) and the [Plugins specification](../openspec/specs/plugins/spec.md).

## Reviewed Registry scope

The user reviewed commit `67d356b47229ef8d15a1e513142d2b688de54fd1` on
`codex/align-accounting-sinigest-20261203`, based on `8dcd51e`.

| Commit    | Review focus                                                                                |
| --------- | ------------------------------------------------------------------------------------------- |
| `0f165f9` | Approved contracts and scope boundaries.                                                    |
| `ca43d9f` | Exact minutes, document discounts, rounding policies and frozen issued totals.              |
| `a4b6db7` | UUID customer contacts without login accounts and token-checked external delivery receipts. |
| `2106611` | Separately installable Swiss QR capability, packages, notices and showroom example.         |
| `91ce01e` | QR input validation and decimal discount editing.                                           |
| `ff468f8` | Host quantity limits and rejection of unsafe monetary totals.                               |
| `890b2e3` | Complete custom service units up to 64 characters.                                          |
| `67d356b` | Net and gross remain bold when a document discount precedes net.                            |

The source ownership and installation paths are unchanged:

| Registry item         | Owned source                                             | Install target                               |
| --------------------- | -------------------------------------------------------- | -------------------------------------------- |
| `accounting`          | `registry/components/plugins/accounting` browser modules | `@components/plugins/accounting`             |
| `accounting-storage`  | Accounting `server` modules                              | `@components/plugins/accounting/server`      |
| `accounting-pdf`      | Accounting `pdf` modules                                 | `@components/plugins/accounting/pdf`         |
| `accounting-swiss-qr` | `registry/components/connectors/accounting-swiss-qr`     | `@components/connectors/accounting-swiss-qr` |

`accounting-products` and `accounting-mailing` are reverse dependents. Generated
`public/r` files come exclusively from `registry/registry.json` through the pinned
shadcn builder. They are distribution artifacts, not authored application modules.

## Consumer adoption

SiniGest installed provider source `890b2e37ffc588754d031f0612d5356cde7ed91f` through
a real named shadcn installation. Its installation archive, hashes, alias mapping
and intentional adaptations are retained under
`docs/registry-sync/2026-12-03-accounting` in the SiniGest repository. The existing
namespace pin remains unchanged for unrelated items.

WORKFLOW integrated the isolated handoff into `feature/prestation-workflow` at
`0e5b9aea89f344b1e3f79aeecffe7000526fe68a`. Its record is
`docs/recipes/2026-12-03-accounting-integration.md` in that repository. SiniGest owns
interventions, actual work, classifications, issuer configuration, the unique
project/invoice link, private Drive publication and composed report/invoice delivery.
Customers remain required contacts; no login or optional customer connector is added.

Later SiniGest changes to long-project limits and multipage PDF layout are recorded
host adaptations. They are not included in this reviewed Registry scope. Generic
promotion requires a separate bounded review; customer-specific limits must not be
copied into Registry without that assessment. Prestations extraction and bank
transport (CAMT, bLink or EBICS) remain outside this change.

## Verification

- Structures: seven executable rules, no findings or coverage warnings.
- Registry: formatting, lint, types, production build and 247 unit/model tests pass after reconciling main.
  Accounting PostgreSQL suites cover contact UUIDs, transaction composition,
  token-checked receipts and immutable monetary snapshots.
- Showroom: Offers/Invoices journeys, decimal-discount editing and QR preview pass.
  All 12 Offers/Invoices browser journeys pass. Net/gross emphasis is checked at
  desktop/mobile widths in light and dark themes.
- Distribution: actual named shadcn installation and disposable-consumer TypeScript
  compilation; no unrelated consumer refresh. QRR/SCOR/NON fixtures are decoded
  independently and checked for payment-sheet geometry.
- SiniGest's integration record reports 344 passing unit/integration tests, seven
  optional skips and 30 passing production-built Chromium journeys against isolated
  PostgreSQL/MinIO and fake mail. These results certify its recorded integration
  snapshot, not later WORKFLOW edits.

The central consumer inventory is prepared separately in Forge Specs. SiniGest is
adopted locally; inspected Template and Corner Website sources do not use this
Registry Accounting engine. Uninspected consumers remain pending review. Source
publication, consumer adoption and deployment are separate actions.

No real invoice, email, payment or production migration was created by these tests.
Before live use, the operator must verify issuer identity, account and numbering,
apply the host migration through its delivery process and complete QR acceptance
with the target bank. This record does not claim SIX certification.
