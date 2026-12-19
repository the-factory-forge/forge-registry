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

Invoice details open on **Line items**. After issuance, **Payments** shows the payment ledger above the same invoice summary. Bind `InvoiceDetail.section` and `onSectionChange` to the host URL for shareable sections. The showroom uses `?section=payments` and omits the parameter for `lines`.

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
- Pass `onDelete(id, version)` only when the host authorizes deletion. Verify the stored customer ownership and the submitted version, then refresh and return to the directory. The title menu confirms deletion before calling the host.
- Add `AccountingProductPicker` through `renderProductPicker` on the creation form or detail, with authorized catalog products localized to the document language and priced in the offer currency. The plus button opens one line dialog. Search or browse the optional catalog for a starting value, or enter a line manually. Apply commits the copy. Cancel leaves the draft untouched. Check the unit price of an unpriced product. Each line is an editable copy.
- Bind `OfferDetail` to issue, decide and send. Omit callbacks for actions the actor cannot perform. For either document type, pass an authorized same-origin `pdfHref` that calls `document(id)` on each request and returns its bytes with `Content-Type: application/pdf`, an inline filename and `Cache-Control: private, no-store`. A browser-based host can instead pass `onGeneratePdf: () => Promise<Blob>` to render on each Preview or Download click. Preview opens a dialog and Download saves the file. Bind Send independently to the authorized `send(id, token)` operation, which generates its own attachment. The footer shows the delivery receipt after transport acceptance. A missing e-mail disables sending without blocking issuance.

## Issuance and delivery

Offers use current customer details unless the draft has a document-specific address. Issue records the commercial terms, sender and revision token. For issued offers, Preview, Download and Send use the issued address override when present and the current customer otherwise. For invoices, these actions render the issued recipient, totals and payment metadata. Hosts that archive final PDF bytes serve that archive for subsequent reads and delivery. A render failure leaves the issued revision and delivery receipt intact, and staff can retry the action. Issue requires at least one line. Quantities use thousandths of a unit, prices use currency minor units, and discount and tax use basis points. Net after discount and tax round half up per line. Hosts supply their own applicable rates.

The first PDF page places the sender in the upper left and the recipient lower on the right. Supply a print-ready PNG or JPEG as the renderer’s optional third argument, for example a data URI from the host’s logo asset. The logo appears above the sender on the PDF only. The generated file combines issued terms and sender with the resolved offer address or invoice’s issued recipient.

Offers and invoices can contain more than 200 lines. Normalized serialized line content is limited to 2,000,000 UTF-8 bytes; per-field limits still apply, including the 2000-character description limit. Oversized content fails validation before saving or issuance.

The shared PDF layout paginates complete line descriptions and notes, preserves every line and keeps page numbers within the page. Each contiguous section has a single light gray heading above its indented descriptions. Ungrouped lines have no heading or indentation. A single tax rate appears in the totals; mixed rates also retain the line tax column. Summary labels and amounts occupy aligned columns, with a distinct gross total. To render a non-payable invoice preparation with the same layout, pass `{ draft: true }` as the fourth `renderInvoicePdf` argument; the title includes the document type and translated draft label and omits the issued number. The host still owns approval, issuance and payment-QR generation. Swiss QR hosts append the payment sheet after the complete commercial document.

The PDF companion embeds regular and bold Liberation Sans 2.1.5. Names such as
Łukasz Ștefan and Dvořák Žaneta remain readable in the commercial document and Swiss
payment sheet. The fonts travel with the named installation as base64 TTF data;
rendering needs no remote font download or host font files. Keep the shipped
`pdf/NOTICE.md` and its SIL Open Font License when redistributing the source.

Staff can save another draft under the same number after issuance. The directory, PDF, email and decision refer to the issued copy until reissue. Reissue replaces the document and sets the offer to Pending with a fresh delivery token. Only pending offers can be accepted or declined.

The send handler takes the issued token the staff member reviewed. It locks the record, resolves the recipient (override or current customer for offers, frozen for invoices), renders the attachment, and sends to that recipient’s email. It marks the revision sent after the provider accepts the request. Repeating a completed send returns the existing receipt. After an ambiguous provider failure, retry with the same token, sender configuration and message copy within the transport’s idempotency window. Reconcile with the provider before retrying outside that window. A Sent indicator records provider acceptance.

Run the Offers and Invoices model/PDF, browser and SQLite tests for pricing, document isolation, access and delivery.

## Exact time, discounts and invoice snapshots

An optional `billableMinutes` on a line uses the hourly `priceMinor` directly, including zero minutes. `quantityMilli` remains available for normal quantities and display compatibility; it does not determine the amount of a minute-based line. Optional `section` retains a grouping label in the PDF. The shared editor preserves both fields and edits exact durations as minutes.

`content.pricing` can set `discountBps`, `taxRounding` (`line`, `rate`, or `rate-chf-0.05`) and `roundFinal`. Without it, existing line-tax/final-CHF-rounding behavior remains. The document discount applies after line discounts and before tax. Remainder cents are allocated proportionally to line bases, with stable line order breaking ties. `rate` calculates tax on each resulting rate group; `rate-chf-0.05` rounds those taxes to five centimes for CHF. For example, `{ taxRounding: "rate-chf-0.05", roundFinal: false }` yields 3158.25 + 255.80 = 3414.05 CHF at 8.1 percent. This is a selectable commercial policy, not a universal tax rule.

New invoice issuance stores `issued.totals`. Balance, directory and PDF reuse it. Legacy invoices without that field retain their previous calculation. A correction deliberately creates a new snapshot under the same number, preserving payments. Hosts can forbid corrections/deletion in their authorization policy; do not expose destructive callbacks where documents must be retained.

## Contacts and composed host workflows

Customers is required; a login account is not. `createAccountingSchema(customers)` preserves UUID customer identifiers (and the existing text default). For standalone contacts, pass a table with `id`, `name`, `email`, `companyName`, `street`, `city`, and `addressComplement` to `createInvoicesService` and omit `users`. Existing account-backed profiles continue to pass both tables. This does not change Customers' own authentication service or migrate its data.

`prepareIssue(context, tx, invoice)` can supply a project-specific `recipient` with the same customer ID and validated `payment` metadata. It runs inside issuance for the first snapshot. When attaching payment data, validate the debtor against the actual billed contact, including any copied address. Return that contact as `recipient` with the original customer ID. A different name or postal address from the prepared or frozen recipient is rejected with `RECIPIENT_PAYMENT_MISMATCH`. The delivery email can change independently. Hosts using email as payment identity must also validate it. Missing or invalid payment configuration must throw here, keeping the saved draft intact. Payment capability validation is server-owned, never accepted from an arbitrary browser payload.

Compose project links and accounting writes in one host transaction by passing a `PluginDatabase` whose select/insert/update/delete methods are bound to the active transaction and whose `transaction` callback reuses it. Acquire host/project locks before invoice locks consistently. A unique host link and a locked retry lookup prevent duplicate invoices. Throwing rolls back both changes. Keep PDF rendering and object storage outside this transaction; reserve publication, upload, recheck the issued token/source version, then finalize. Retry publication against the same invoice.

For a separately composed delivery, call `recordSent(id, token, acceptedAt)` only after transport acceptance. It enforces the `send` permission, locks the invoice, rejects stale tokens/invalid timestamps and returns the original receipt on retry. It performs no transport. Hosts archive exact reviewed attachments and bind their delivery snapshot to the issued token.

The optional [Swiss QR connector](./accounting-swiss-qr.md) owns structured banking validation and the payment sheet. CAMT, EBICS/bLink, bank synchronization and a generic Prestations plugin are separate future work.

## PDF column alignment

Grouped descriptions sit 8 pt inside their section heading. Quantities end at a shared right edge and units start 4 pt later. The totals block starts at the left edge of the quantity heading. Numeric amounts stay right-aligned. A single tax rate stays in
the totals; mixed rates add the localized tax column (TVA in French). The shared
renderer applies this layout to offers, drafts and issued invoices.

Directory rows use `customer` for the owner of `customerId`. If the issued name differs, `recipientName` appears separately without a profile link. Searches match both names. Update the storage companion with the UI.

## Offer recipient and preview

Pass authorized `customers` to `OfferDetail` for search. Choosing a complete contact immediately stages a copy in `OfferInput.address`. Reopen the dialog to see the check mark or review the fields in Manual entry. Incomplete contacts open the form for correction. Apply stages manual changes, Save draft persists the selection and selecting Original customer clears the override. The customer ID and authorization scope never change. Converting an accepted offer copies its issued address override into the new invoice draft. Staff can change it or restore the original customer before issuance. When there is no override the invoice uses its own customer resolution at issue. Reopening an existing linked invoice never overwrites its recipient. A missing override email blocks sending and never falls back to the owner. Upgrade storage, UI and PDF companions together before enabling overrides.

Supply `onGenerateDraftPdf` to render the validated local draft on demand. Pass its argument to `<OfferDocument offer={document} draft />`. This callback never issues, stores or sends a document. Keep issued delivery on the authorized server path.

## Document editing

The offer title includes a recipient dialog. The title menu holds authorized secondary actions. After totals, PDF controls stay on the left. On the right, Issue gives way to Send. Pending offers keep decisions in the menu until delivery, then show Decline and Accept in the footer. Decisions are also available directly when the host omits delivery. Acceptance leads to invoice creation or opening, refusal to revision. Sent or partially paid invoices prioritize settlement until the balance reaches zero. Delivery remains separate from business status. Preview renders the PDF inside the page. Only Download saves a file. Notes precede the line table. Invoice settlement stays below the document and is hidden in print.

Pass `collaborators` as authorized `{ id, name }` options to the editors and details. The selector applies to timed lines. Only the optional `collaboratorId` is stored. The host must check assignment permissions when accepting writes. Omit the list to keep existing assignments without exposing names. No Employees dependency is required.

Manual lines default to No group. Choose an existing group or create one in the same dialog. A catalog copy can supply its own group. Use `renderProductPicker={(add) => <AccountingProductPicker products={products} onAdd={add} />}`. The picker inherits the current document rate for products without a rate. An explicit `taxBps` wins, including zero. Custom pickers can use the second argument to `renderProductPicker(add, defaultTaxBps)`. Outside the editor, pass the rate to `productLine(product, defaultTaxBps)`. New manual lines start at 810 basis points for CHF and zero for other currencies. Changing the document default updates lines matching the previous default and preserves exceptions. Moving a line to another group adopts the destination section.

Discounts and non-default tax rates reveal their respective inline columns. Line net excludes tax and includes the line discount. Group amounts use the same basis. The document discount is allocated before tax. The summary shows each rate and any final rounding adjustment. The host's pricing policy still controls rounding.

### Inline invoices

Pass `onSave(version, content)`, `customers`, `collaborators` and `renderProductPicker` to InvoiceDetail. The same controls handle dates, lines, sections and recipients on both documents. A correction replaces the issued snapshot on save and retains recorded payments. Issuing freezes the address override under the original customer ID. Send uses this frozen recipient. Render `onGenerateDraftPdf` with InvoiceDocument and the draft flag. Settlement and sending are available only on saved issued invoices.

Hour entry converts decimal hours to the nearest minute and displays the resulting minutes. Unit pricing supports presets and custom units.
