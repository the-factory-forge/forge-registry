# Accounting

Staff prepare offers, issue invoices and record payments for existing Customers contacts. The [showroom](/en/accounting) includes both directories, editable examples and simulated delivery. Mount the same Accounting component globally and in each customer’s Accounting tab.

## Installation

Install the UI with `shadcn add @forge/accounting`. Add `@forge/accounting-storage` for SQLite, `@forge/accounting-pdf` for A4 generation, `@forge/accounting-products` for catalog lines, and `@forge/accounting-mailing` for delivery. The UI can use host callbacks independently.

Compose the schema with the same customer profile and auth user table used by Customers. Export the returned tables to the host’s Drizzle configuration, then generate, review and apply the host migration. Each customer foreign key restricts deletion while accounting documents exist.

```ts
import { createOfferMailer } from "@/components/connectors/accounting-mailing/server";
import { renderOfferPdf } from "@/components/plugins/accounting/pdf/render.server";
import {
  createAccountingSchema,
  createOffersService,
} from "@/components/plugins/accounting/server";
import { sendResendEmail } from "@/components/plugins/mailing/resend.server";

const schema = createAccountingSchema(customers);
const sender = { issuer: company.legalName, issuerAddress: company.postalAddress };
const service = createOffersService({
  db,
  schema,
  customers,
  users,
  authorize,
  ...sender,
  currency,
  locale,
  renderPdf: (issued) => renderOfferPdf(issued, documentLabels, company.printLogo),
  sendEmail: createOfferMailer({
    brand,
    copy: localizedOfferEmail,
    deliver: (email) => sendResendEmail(mailConfig, email),
  }),
});
```

Bind `service.client(staffContext)` to authenticated server handlers. Enforce `list` for directory access and `read` for each returned record. Global lists pass an undefined owner to the list guard. Check create, edit, issue, decide and send permissions separately. Each PDF action checks access to the document. Offers read the current customer; invoices retain their issued recipient. Supply trusted sender identity, currency, locale, translations and email credentials from host configuration.

## Migrating from Offers

Replace `@forge/offers` and its four suffixed registry names with `@forge/accounting` and the matching companions. Import browser components from `@/components/plugins/accounting`, storage from its `server` entrypoint, and PDF renderers from `pdf/render.server`. The two connector directories now start with `accounting-`. The Products picker is `AccountingProductPicker`. Update host navigation and imports before removing retired source files.

Compose `createAccountingSchema(customers)` once and pass it to both services. IDs remain unique text keys. Each document number is a SQLite autoincrement primary key. Import explicit numbers and advance `sqlite_sequence` to at least the PostgreSQL sequence high-water mark to prevent reuse. Generate and inspect the additive invoice migration in the host. During cutover, pause old writers and run `await db.transaction(tx => backfillOfferDraftTotals(tx, schema))` from the Accounting server entrypoint to update the directory totals of pre-existing CHF drafts. The backfill is repeatable and skips issued records. Issued offers without a rounding marker retain their original amounts when rendered. Existing PDF rows may remain in place as archives. The services no longer read or write them. A new draft or reissue uses current pricing.

## Shared pricing

Both workflows use integer minor units, thousandths for quantities and basis points for discounts and tax. Each line rounds discounted net and tax half up. After summing lines, CHF documents round gross to the nearest five centimes. The editor, document detail and PDF show a signed adjustment when needed. For example, CHF 745.89 rounds to CHF 745.90 and CHF 745.87 rounds to CHF 745.85. All balances and directory amounts use the final total.

## Invoice workflow

Mount `Accounting` with a controlled section, offer and invoice links, and the selected child. Bind `InvoicesList` to `list({customerId, search, status, sort, pageSize, cursor})`. Persist directory controls in the host URL. Render `InvoiceEditor` for creation and corrections and `InvoiceDetail` for issuance, PDF delivery, payments and deletion. Expose only authorized callbacks. The host's local ISO date supplies the initial invoice date and the default due date 30 calendar days later.

Invoice details open on **Line items**. After issuance, **Payments** shows the payment ledger below the same invoice summary. Bind `InvoiceDetail.section` and `onSectionChange` to the host URL for shareable sections. The showroom uses `?section=payments` and omits the parameter for `lines`.

Configure `createInvoicesService` with the same schema, customer and user tables, currency, sender and locale, plus `today`, invoice `authorize`, `authorizeOfferRead`, `renderPdf: renderInvoicePdf` and optional `sendEmail: createInvoiceMailer(...)`. Both services expose `client(staffContext)`. The invoice list guard receives the customer scope and the service checks each returned record individually.

| Staff action                                 | Invoice client operation                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Create directly or convert an accepted offer | `create(customerId, input)` or `fromOffer(offerId)`                                                                                   |
| Edit or issue                                | `save(id, version, input)`, `issue(id, version)`                                                                                      |
| Record or correct a payment                  | `addPayment(id, version, {date, amountMinor})`, `editPayment(id, version, paymentId, input)`, `removePayment(id, version, paymentId)` |
| Retrieve the current PDF, send or delete     | `document(id)`, `send(id, token)`, `delete(id, version)`                                                                              |

Assign an `INV-00001`-style number on creation. Conversion locks the source offer and uses its accepted snapshot. Repeat requests open the same linked invoice. The documents then evolve independently. Deleting the invoice releases the offer for conversion. Deleting the offer clears the link and preserves the invoice.

An issued edit records a new revision, retains payments, and clears the sent receipt. Staff explicitly send that revision using its delivery token. Invoice deletion removes the current PDF and payments at any status after confirmation.

Amounts are positive in the invoice currency. Recording, changing or removing a payment updates the outstanding amount and the Open, Partially paid or Paid status. Writes reject overpayments and totals below payments received. Overdue includes issued documents with an outstanding balance after the due date in the host's timezone.

## UI and routes

- Pass the same `sender` to `OfferEditor` and `OfferDetail`. Its optional `issuerAddress` is a multiline postal address. The editor and printed drafts show the current sender and Customers address. The detail screen hides both address blocks. The recipient block uses the company name when available, otherwise the contact name, followed by the postal address. Printed issued offers use the issued sender and the current customer address. Older issued offers show the sender name they recorded.
- Bind `OffersList` to `list({ customerId, search, status, sort, cursor, pageSize })`. The result provides `items` and `nextCursor`. Store filters, sort and page in the route. An authorized page may be empty and still have a next cursor.
- Add `sectionHrefs.accounting` and `accountingContent` to `CustomerDetailPage` and mount Accounting with the selected offer or invoice directory scoped to that customer. Installing Customers alone leaves this section hidden.
- Mount `OfferEditor` for creation. Supply accessible customers and their profile links. Map creation to `create(customerId, values)`, refresh and navigate to detail.
- Pass `onSave(version, values)` to `OfferDetail` for authorized inline editing and bind it to `save(id, version, values)`. Refresh the offer before resolving the callback. The detail replaces the former Edit link supplied by `editHref`. Cancel discards local changes. A stale save rejects with `CONFLICT` and preserves local input. Reload the latest record before retrying.
- Pass `onDelete(id, version)` only when the host authorizes deletion. Verify the stored customer ownership and the submitted version, then refresh and return to the directory. The Actions card confirms deletion before calling the host.
- Add `AccountingProductPicker` through `renderProductPicker` on the creation form or detail, with authorized catalog products localized to the document language and priced in the offer currency. The plus button offers **Entry** for a blank line and **Product** to list catalog products in a modal. Descriptions appear beside product names and truncate when space runs out. Selecting a product directly adds it to the draft and closes the modal. Check the unit price of an unpriced product. Each line is an editable copy.
- Bind `OfferDetail` to issue, decide and send. Omit callbacks for actions the actor cannot perform. For either document type, pass an authorized same-origin `pdfHref` that calls `document(id)` on each request and returns its bytes with `Content-Type: application/pdf`, an inline filename and `Cache-Control: private, no-store`. A browser-based host can instead pass `onGeneratePdf: () => Promise<Blob>` to render on each Preview or Download click. Preview opens a new tab and Download saves the file. Bind Send independently to the authorized `send(id, token)` operation, which generates its own attachment. The sidebar groups offer actions and PDF controls in one card, beside the document on wide screens and above it on narrow screens. Actions starts open and remembers the user’s choice across offers in the same browser. The toggle sits level with the status badge and collapses to an icon when closed. On wide screens the toolbar stays visible and the panel keeps its border while the contents scroll beneath their section headings. Closing it gives the document the full width and preserves unsaved edits.

## Issuance and delivery

Drafts use current customer details. Issue records the commercial terms, sender and revision token. For offers, Preview, Download and Send fetch the current customer. For invoices, these actions render the issued recipient, totals and payment metadata. Hosts that archive final PDF bytes serve that archive for subsequent reads and delivery. A render failure leaves the issued revision and delivery receipt intact, and staff can retry the action. Issue requires at least one line. Quantities use thousandths of a unit, prices use currency minor units, and discount and tax use basis points. Net after discount and tax round half up per line. Hosts supply their own applicable rates.

The first PDF page places the sender in the upper left and the recipient lower on the right. Supply a print-ready PNG or JPEG as the renderer’s optional third argument, for example a data URI from the host’s logo asset. The logo appears above the sender on the PDF only. The generated file combines issued terms and sender with the offer’s current customer or invoice’s issued recipient.

Offers and invoices can contain more than 200 lines. Normalized serialized line content is limited to 2,000,000 UTF-8 bytes; per-field limits still apply, including the 2000-character description limit. Oversized content fails validation before saving or issuance.

The shared PDF layout paginates complete line descriptions and notes, preserves every line and keeps page numbers within the page. It shows the description first, its optional section as context, and any remaining description lines below. A single tax rate appears in the totals; mixed rates also retain the line tax column. Summary labels and amounts occupy aligned columns, with a distinct gross total. To render a non-payable invoice preparation with the same layout, pass `{ draft: true }` as the fourth `renderInvoicePdf` argument; the title uses the translated draft label and omits the issued number. The host still owns approval, issuance and payment-QR generation. Swiss QR hosts append the payment sheet after the complete commercial document.

The PDF companion embeds regular and bold Liberation Sans 2.1.5. Names such as
Łukasz Ștefan and Dvořák Žaneta remain readable in the commercial document and Swiss
payment sheet. The fonts travel with the named installation as base64 TTF data;
rendering needs no remote font download or host font files. Keep the shipped
`pdf/NOTICE.md` and its SIL Open Font License when redistributing the source.

Staff can save another draft under the same number after issuance. The directory, PDF, email and decision refer to the issued copy until reissue. Reissue replaces the document and sets the offer to Pending with a fresh delivery token. Only pending offers can be accepted or declined.

Standalone sends and PDF downloads need a database that opens **independent** transactions. Never wrap these operations in the host transaction described below for project links. Apply the nullable `delivery_attempt` and `sent_to` text columns on each table before upgrading. PDF rendering runs outside SQLite. Sending rechecks access, version, token and recipient before reserving the attempt. The provider runs after commit. A second client cannot send or change this document until acceptance is recorded.

After a timeout or crash, refresh the document. If `deliveryAttempt` remains, wait until `reviewAfter` (five minutes), verify the actual outcome with the provider and call `resolveDelivery(id, token, attempt.id, accepted)` with send permission. A positive result records confirmation time and the actual recipient in `sentTo`. A negative result releases the reservation without sending and advances the document version to invalidate older renders. Reload the document before editing. Leave an unknown outcome pending. See the [transaction contract](./persistence.md).

The handler marks the revision sent after the provider accepts the request. Repeating a completed send returns the existing receipt. If the provider response is lost, reconcile the delivery before retrying unless the provider still guarantees deduplication with the same token and identical message. A changed recipient, attachment or sender can invalidate that guarantee. A Sent indicator records provider acceptance.

Run the Offers and Invoices model/PDF, browser and SQLite tests for pricing, document isolation, access and delivery.

## Exact time, discounts and invoice snapshots

An optional `billableMinutes` on a line uses the hourly `priceMinor` directly, including zero minutes. `quantityMilli` remains available for normal quantities and display compatibility; it does not determine the amount of a minute-based line. Optional `section` retains a grouping label in the PDF. The shared editor preserves both fields and edits exact durations as minutes.

`content.pricing` can set `discountBps`, `taxRounding` (`line`, `rate`, or `rate-chf-0.05`) and `roundFinal`. Without it, existing line-tax/final-CHF-rounding behavior remains. The document discount applies after line discounts and before tax. Remainder cents are allocated proportionally to line bases, with stable line order breaking ties. `rate` calculates tax on each resulting rate group; `rate-chf-0.05` rounds those taxes to five centimes for CHF. For example, `{ taxRounding: "rate-chf-0.05", roundFinal: false }` yields 3158.25 + 255.80 = 3414.05 CHF at 8.1 percent. This is a selectable commercial policy, not a universal tax rule.

New invoice issuance stores `issued.totals`. Balance, directory and PDF reuse it. Legacy invoices without that field retain their previous calculation. A correction deliberately creates a new snapshot under the same number, preserving payments. Hosts can forbid corrections/deletion in their authorization policy; do not expose destructive callbacks where documents must be retained.

## Contacts and composed host workflows

Customers is required; a login account is not. `createAccountingSchema(customers)` preserves UUID customer identifiers (and the existing text default). For standalone contacts, pass a table with `id`, `name`, `email`, `companyName`, `street`, `city`, and `addressComplement` to `createInvoicesService` and omit `users`. Existing account-backed profiles continue to pass both tables. This does not change Customers' own authentication service or migrate its data.

`prepareIssue(context, tx, invoice)` can supply a project-specific `recipient` with the same customer ID and validated `payment` metadata. It runs inside issuance and only for the first snapshot; corrections preserve those identities. Missing or invalid payment configuration must throw here, keeping the saved draft intact. Payment capability validation is server-owned, never accepted from an arbitrary browser payload.

Compose project links and accounting writes in one host transaction by passing a `PluginDatabase` whose select/insert/update/delete methods are bound to the active transaction and whose `transaction` callback reuses it. Acquire host/project locks before invoice locks consistently. A unique host link and a locked retry lookup prevent duplicate invoices. Throwing rolls back both changes. Keep PDF rendering and object storage outside this transaction; reserve publication, upload, recheck the issued token/source version, then finalize. Retry publication against the same invoice.

For a separately composed delivery, call `recordSent(id, token, acceptedAt)` only after transport acceptance. It enforces the `send` permission, locks the invoice, rejects stale tokens/invalid timestamps and returns the original receipt on retry. It performs no transport. Hosts archive exact reviewed attachments and bind their delivery snapshot to the issued token.

The optional [Swiss QR connector](./accounting-swiss-qr.md) owns structured banking validation and the payment sheet. CAMT, EBICS/bLink, bank synchronization and a generic Prestations plugin are separate future work.

## PDF column alignment

The quantity column is left-aligned, and the totals block starts on the same
vertical line. Numeric amounts stay right-aligned. A single tax rate stays in
the totals; mixed rates add the localized tax column (TVA in French). The shared
renderer applies this layout to offers, drafts and issued invoices.
