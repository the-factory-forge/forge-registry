# Design

## Context

See proposal.md. Registry stores commercial documents as JSON and derives directory projections. SiniGest uses UUID customer contacts, exact billable minutes and a project lock shared with reviewed delivery. Its delivery service already freezes attachment bytes and retries only unaccepted messages.

## Goals / Non-Goals

Use one pricing implementation and one payment ledger while retaining the existing host workflow. Preserve historical documents and the default Offers behavior. No new Prestations plugin, bank transport or broad Customers rewrite.

## Decisions

- Extend the existing line model with optional exact minutes and section labels; preserve these through editing. Add a document discount and explicit rounding policy. Defaults retain current behavior; SiniGest selects tax per rate rounded to CHF 0.05. Allocate global discounts proportionally across tax bases with deterministic remainder handling.
- New invoice snapshots store their calculated totals. PDF, directory and balance use that snapshot. Legacy invoices use their previous calculation. Invoice recipient and host-supplied payment metadata freeze at issue; Offers retain their documented current-recipient behavior.
- Keep Customers mandatory. The Accounting storage adapter accepts contact columns on the customer table or the existing separate user table, and supports UUID foreign keys. Do not create login accounts or an optional customer connector.
- Reuse PluginDatabase transaction composition already implemented by SiniGest Drive. Do not add another transaction API. Add only an authorized token-checked external delivery receipt operation.
- Ship Swiss QR as an optional server connector. It validates a structured creditor/debtor, positive CHF amount, IBAN and matching reference type before appending an A4 payment sheet. The host stores validated payment data with the issued invoice, so later settings changes cannot alter it.
- SiniGest owns a unique project/invoice link and recoverable Drive publication, using its existing lock order and storage protocol. PDF/S3 work runs outside the SQL transaction. Reviewed delivery binds invoice token and source revision. Full-payment confirmation writes the remaining Accounting balance atomically with project completion.

## Risks / Trade-offs

- Legacy calculation drift → explicit fallback and regression fixtures; no rewrite of historical invoices.
- SQL/S3 cannot commit together → reserve publication, upload with stable identity, then recheck and finalize; retries reuse the invoice.
- Customer and bank edits → snapshot at issue; block issuance without verified issuer configuration.
- Source portability → declared dependency closure and actual shadcn installation; host changes remain outside managed source.
- SIX portal unavailable → independent QR decoding and PDF geometry checks; report official portal/physical validation as pending.

## Migration Plan

Commit Registry in small local groups on its dedicated branch. Adopt its exact unpublished source in the SiniGest branch, with additive migrations and no live application. Pass those commits to WORKFLOW for integration rather than modifying its branch. A deployment must separately configure and verify the issuer and apply migrations; a source rollback must preserve issued documents and ledger tables.
