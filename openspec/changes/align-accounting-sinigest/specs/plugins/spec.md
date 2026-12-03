## MODIFIED Requirements

### Requirement: Accounting plugin

`@forge/accounting` SHALL install Offers and Invoices together. Both directories SHALL be reachable under Accounting in the intranet and customer detail, and use the same customer-scoped views. Customers SHALL remain a required relationship without requiring a login account. Products, Mailing and Swiss QR connectors, storage and PDF generation SHALL be optional companions.

#### Scenario: Reading commercial line amounts

- **WHEN** staff view or edit offer or invoice line items, or generate their PDF
- **THEN** unit price and net column headers SHALL include the document currency, line amounts SHALL omit the currency, and totals SHALL retain it
- **AND** on-screen line numbers SHALL remain visible with a visually hidden, accessible position column header

#### Scenario: Rounding commercial documents

- **WHEN** a new offer or invoice in CHF has discounted net and tax summed across its lines
- **THEN** the default policy SHALL round its final gross to the nearest CHF 0.05 and show any signed adjustment between tax and gross in the editor, detail and PDF
- **AND** directory totals and settlement SHALL use that final gross, other currencies SHALL retain their minor-unit precision, and previously issued offers SHALL preserve the original amount in each generated PDF until reissued

#### Scenario: Generating a customer PDF on demand

- **WHEN** staff preview, download or send an issued offer or invoice
- **THEN** offers SHALL read the current customer name and address; invoices SHALL retain their issued recipient, monetary totals and payment metadata. Rendering SHALL use the issued commercial terms, sender and rounding rules
- **AND** Send SHALL use the email from the same recipient snapshot used for the attachment and record delivery only after transport acceptance
- **AND** viewing, issuing, editing or settling a document SHALL perform no PDF generation

#### Scenario: Converting an accepted offer

- **WHEN** staff create an invoice directly or from an accepted offer
- **THEN** creation SHALL allocate a permanent INV reference, use the host's local date and default the editable due date to 30 calendar days later
- **AND** conversion SHALL copy the accepted terms and currency and return one linked invoice across retries and concurrent requests. Later document edits SHALL be independent.

#### Scenario: Switching invoice detail sections

- **WHEN** staff open an invoice detail
- **THEN** Line items SHALL be the default section and Payments SHALL become available after issuance
- **AND** selecting Payments SHALL show the payment ledger in place of line details while retaining the invoice header, financial summary and Actions sidebar

#### Scenario: Collecting and correcting an invoice

- **WHEN** staff record, edit or remove a dated payment on an issued invoice
- **THEN** the service SHALL authorize and version-check the operation and recalculate the outstanding balance and the Open, Partially paid or Paid status
- **AND** it SHALL reject overpayment and invoice edits below the amount received, and the overdue filter SHALL include positive outstanding balances after the due date
- **AND** the Settled action SHALL record one payment dated today for the remaining balance of an issued invoice when the actor can add payments

#### Scenario: Correcting, sending or deleting an issued invoice

- **WHEN** staff save an edit to an issued invoice
- **THEN** the service SHALL preserve the number and payments, record the revised commercial terms and clear its delivery receipt. Staff SHALL explicitly send the new revision.
- **AND** a rendering or delivery failure SHALL leave the revision and receipt intact, and retries SHALL use the current revision's delivery token
- **AND** authorized deletion after confirmation SHALL remove only the selected document and its dependent PDF or payments, release a deleted invoice's offer for future conversion, and preserve an invoice when its offer is deleted

## ADDED Requirements

### Requirement: Exact commercial pricing

Accounting SHALL support exact billable minutes, including zero, visible line discounts and an optional document percentage discount before tax. The calculation SHALL use integer minor units and explicit rounding policies. Issued invoices SHALL preserve their calculated totals independently of later changes to defaults.

#### Scenario: Exact time and global discount

- **WHEN** a host invoices 61 minutes at an hourly price and applies line and document discounts
- **THEN** the net SHALL use 61/60 hours without intermediate decimal-hour rounding, and tax SHALL apply after both discounts
- **AND** zero billable minutes SHALL remain zero and the PDF SHALL distinguish the billed duration and discounts

#### Scenario: Host tax policy

- **WHEN** the selected policy rounds tax per rate to CHF 0.05 on a net of CHF 3158.25 at 8.1 percent
- **THEN** tax SHALL be CHF 255.80 and the payable amount CHF 3414.05
- **AND** documents without this policy SHALL retain their original rounding behavior

### Requirement: Invoice host composition

Accounting SHALL allow host transactions to compose invoice changes with host-owned links and state. External delivery receipts SHALL require authorization and the current issue token. Customers SHALL exist before invoice creation and their identifier type SHALL be preserved.

#### Scenario: Composed delivery receipt

- **WHEN** an authorized host records transport acceptance for the current issued invoice token
- **THEN** the receipt SHALL be idempotent and SHALL not send another message
- **AND** a stale token or unauthorized actor SHALL not alter the receipt

#### Scenario: Customer contact without login

- **WHEN** the host supplies an existing UUID customer contact without a login account
- **THEN** staff SHALL create, issue and list its invoice without creating an authentication identity

### Requirement: Swiss QR invoice capability

The separately installable Swiss QR capability SHALL append a Swiss payment section to an issued CHF invoice. It SHALL validate structured addresses, bounded positive amounts, account checksum and reference/account compatibility. Its payment data SHALL belong to the issued snapshot.

#### Scenario: Valid payment sheet

- **WHEN** an invoice has valid Swiss payment data
- **THEN** the generated PDF SHALL contain a decodable Swiss QR using its issued amount, creditor, debtor and reference with the specified payment-sheet dimensions

#### Scenario: Invalid or changed payment data

- **WHEN** required payment data is missing, non-finite, invalid or incompatible with its account
- **THEN** generation SHALL fail before creating a payable document
- **AND** changing host bank settings after issue SHALL not alter a previously issued invoice
