# SiniGest UI alignment — 2 December 2026

The comparison used current remote main `cd554df0281abceb3704b0854633be41fd5dfecc`,
ahead of local Registry 0.0.2. The source website was SiniGest branch
`feature/prestation-workflow`, starting at `46980e1` for this adoption.

## Findings and ownership

| Finding                                                                     | Shared correction                                                                                                      | Consumer reconciliation                                                                                    |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Full Customers/Projects frames differed from the common table frame         | Reuse existing `tablePageClass`; leave embedded lists in their parent frame                                            | SiniGest directories already adopted the frame in the preceding lot                                        |
| Standalone Drive space directory retained separate width and gutters        | Follow-up to `3456578`: reuse existing `tablePageClass` in `DrivePage`; preserve scoped `DriveBrowser`                 | Apply only the matching plugin delta; SiniGest's root Drive uses the host-owned `ClientDriveExplorer`      |
| Long names could create oversized table columns                             | Clamp customer/project names and project owners to two lines, retaining accessible full names and titles               | Keep the equivalent SiniGest customer/project treatment                                                    |
| Section styles were copied in three plugins and drifted in the host project | Extract `section-navigation` from the current Customers/Projects/Accounting treatment                                  | Reuse the same classes in SiniGest customer and project navigation                                         |
| Buttons, badge dimensions and pagination differed in older relocated copies | Current Registry already supplies the correction; preserve that source                                                 | Adopt current employee button styles/status toggle and canonical pagination, with compatibility re-exports |
| PDF blob iframe depended on Chromium's native viewer                        | Standalone `pdf-preview`, local PDF.js worker, existing authorized bytes, page navigation/zoom and translated feedback | Keep French labels, downloads, revisions, permissions and delivery workflow in SiniGest                    |

Existing helpers cover the common frame; another page layout component would
add a second owner. Section navigation has three concrete shared consumers.
PDF review is independently useful for accounting, reports and stored documents;
it is not a connector and does not issue, validate, download or send documents.
No existing Registry viewer or connector provided native-viewer-independent PDF
rendering. The accounting-mailing connector remains responsible for its own mail
integration; it is not required by this reader.

The drift came from partial source adoption: current generic helpers were present
while relocated intranet copies retained older classes. Whole-plugin overwrites
would also remove SiniGest's contact-only customer model, optimistic form bases,
manual billing/payment rules and invitation adapters. The reconciliation is
bounded; it does not claim every plugin matches current main. The public SiniGest
shell/branding and newer Registry employee profile-page behavior were preserved
in their respective owners, rather than replacing host business pages.

## Verification and impact

Registry: formatting/lint/type checks pass without warnings; 237 unit tests pass.
Customers (10), Projects (7) and standalone PDF (1) Chromium scenarios pass after
adapting old selectors to main's heading permalinks, project back link and
accounting-document reference guard. The final project layout checks pass after
long-name refinement. The PDF scenario disables the native viewer and checks
restrictive CSP, two pages, zoom, narrow/light/dark layout and invalid input.
A real shadcn 4.22.1 installation of Customers, Projects, Employees, Accounting and
PDF preview, with their full dependency closure, succeeds in a disposable consumer.
Generated `public/r` matches source; namespace restoration is retained in the
origin site's adoption evidence.

The standalone Drive frame follow-up passes the same 237 unit tests, formatting,
lint and type checks, plus 13 existing Drive listing Chromium scenarios. A real
shadcn installation of Drive and its dependency closure creates 48 files in a
disposable Vite consumer; its build and types pass. The rendered directory is
centered at a 1280px maximum width on a 1600px viewport and fits a 390px viewport
without page overflow. Host `className` overrides remain usable. `DriveBrowser`
and the rest of the source file are unchanged; the SiniGest plugin delta alone
does not change its host-owned Drive root. Terminal60's recorded Drive usage
remains pending review, with no other consumer adoption or deployment claimed.

SiniGest: eight production-built Chromium journeys pass on disposable PostgreSQL
and S3-compatible storage, covering directory geometry at 1920/1440/768/390px,
employees, actual PDF rendering/downloads, reviewed attachment bytes, split mail
retry, permissions and manual payment completion. Mail transports are fake; the
previous real send was not repeated or changed.

Reverse dependencies include Customers, Projects, Accounting and their storage,
agent, Bexio, Drive, PDF, product and mailing companions. The inventory identifies
SiniGest Customers and The Corner Factory website's Customers–Bexio composition.
Only SiniGest is adopted here; The Corner Factory website remains a follow-up.
Template's recorded installed subset does not include these three plugins or the
new standalone items. Other generic UI usage is not exhaustively inventoried.
Source publication, other consumers and deployment remain separate.
