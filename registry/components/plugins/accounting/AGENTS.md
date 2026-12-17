# Accounting

Read the [integration guide](../../../../docs/accounting.md) and the [Offers requirement](../../../../openspec/specs/plugins/spec.md#requirement-accounting-plugin).

The model owns minor-unit pricing, issued snapshots and directory projections. The creation editor and detail inline draft share line parsing, ordering and table presentation. The detail captures the starting version when staff first change the draft. The editor and detail share address blocks. The host supplies the sender address and the PDF renderer takes the host’s print logo. Keep the issued commercial terms and sender. Offers read the current recipient on demand. Invoices freeze the recipient, monetary totals and optional validated payment metadata at issue. The detail and directory share status presentation. The SQLite companion takes the writer lock before reading the offer and authorizes against its stored owner. Keep PDF generation out of list, detail, save and issue operations. Draft changes preserve the issued state until reissue. Follow [standalone delivery](../../../../docs/accounting.md#standalone-delivery). Render PDFs and send email outside write transactions. Recheck access and the recipient before reserving a send. Test concurrent saves and duplicate sends.

The Actions sidebar starts open because it contains issuance, decisions and delivery. Remember the user’s choice across offer details. Follow the [content sidebar guidance](../../layouts/content-sidebar-layout/AGENTS.md).

The optional Products and Mailing connectors depend on Accounting. Keep their imports out of the base plugin. The showroom uses the Customers preview provider, the Products preview catalog and simulated delivery.

Verify `tests/offers.test.mjs`, `tests/offers.browser.mjs` and `tests/persistence/offers.integration.mjs`. Changes to recipient details also affect the Customers profile section.

Accounting owns the shared line editor, directory, pricing and PDF layout. Default pricing rounds CHF after line net and tax; explicit host policies can round tax by rate. Preserve exact minutes, document discounts and grouping fields through shared editors. Legacy issued offers have no rounding marker. Preserve their historical totals when rendering.

Invoice writes lock and version-check the stored invoice. A unique nullable offer reference and a lock on conversion guarantee one invoice per offer. Deleting a source offer keeps the invoice. An issued correction replaces the commercial snapshot atomically. Payment edits affect settlement only.

The Invoice Actions sidebar also starts open for issuance and payment-related workflow access. Verify `tests/invoices.test.mjs`, `tests/invoices.browser.mjs` and `tests/persistence/invoices.integration.mjs` alongside Offers.

Verify `tests/accounting-pricing.test.mjs` and `tests/persistence/accounting-contacts.integration.mjs` for host pricing, UUID contacts, transaction composition and external receipts. Invoice PDF/balance must use the issued totals when present; legacy snapshots retain their fallback.
