# Accounting

Staff prepare offers, issue invoices and record payments for existing Customers profiles. The [showroom](/en/accounting) includes both directories, editable examples and simulated delivery. Mount the same Accounting component globally and in each customer’s Accounting tab.

## Installation

Install the UI with `shadcn add @forge/accounting`. Add `@forge/accounting-storage` for PostgreSQL, `@forge/accounting-pdf` for A4 generation, `@forge/accounting-products` for catalog lines, and `@forge/accounting-mailing` for delivery. The UI can use host callbacks independently.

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

Bind `service.client(staffContext)` to authenticated server handlers. Enforce `list` for directory access and `read` for each returned record. Global lists pass an undefined owner to the list guard. Check create, edit, issue, decide and send permissions separately. Each PDF action reads the current customer profile after checking access to the document. Supply trusted sender identity, currency, locale, translations and email credentials from host configuration.

## Migrating from Offers

Replace `@forge/offers` and its four suffixed registry names with `@forge/accounting` and the matching companions. Import browser components from `@/components/plugins/accounting`, storage from its `server` entrypoint, and PDF renderers from `pdf/render.server`. The two connector directories now start with `accounting-`. The Products picker is `AccountingProductPicker`. Update host navigation and imports before removing retired source files.

Compose `createAccountingSchema(customers)` once and pass it to both services. The existing offer and offer-document PostgreSQL tables keep their names, references and sequences. Generate and inspect the additive invoice migration in the host. During cutover, pause old writers and run `await db.transaction(tx => backfillOfferDraftTotals(tx, schema))` from the Accounting server entrypoint to update the directory totals of pre-existing CHF drafts. The backfill is repeatable and skips issued records. Issued offers without a rounding marker retain their original amounts when rendered. Existing PDF rows may remain in place as archives. The services no longer read or write them. A new draft or reissue uses current pricing.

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

Drafts use current customer details. Issue records the commercial terms, sender and revision token. Preview, Download and Send each fetch the customer and generate a fresh PDF when invoked. A render failure leaves the issued revision and delivery receipt intact, and staff can retry the action. Issue requires at least one line. Quantities use thousandths of a unit, prices use currency minor units, and discount and tax use basis points. Net after discount and tax round half up per line. Hosts supply their own applicable rates.

The first PDF page places the sender in the upper left and the recipient lower on the right. Supply a print-ready PNG or JPEG as the renderer’s optional third argument, for example a data URI from the host’s logo asset. The logo appears above the sender on the PDF only. The generated file combines the issued terms and sender with the current customer name and postal address.

Staff can save another draft under the same number after issuance. The directory, PDF, email and decision refer to the issued copy until reissue. Reissue replaces the document and sets the offer to Pending with a fresh delivery token. Only pending offers can be accepted or declined.

The send handler takes the issued token the staff member reviewed. It locks the record, reads the customer once, renders the attachment, and sends to the email address from that same read. It marks the revision sent after the provider accepts the request. Repeating a completed send returns the existing receipt. After an ambiguous provider failure, retry with the same token, sender configuration and message copy within the transport’s idempotency window. Reconcile with the provider before retrying outside that window. A Sent indicator records provider acceptance.

Run the Offers and Invoices model/PDF, browser and PostgreSQL tests for pricing, document isolation, access and delivery.
