# Proposal

## Why

SiniGest has approved billable work and reviewed delivery, but its preparation PDF is not a native issued invoice. Adopting Registry Accounting must preserve exact minutes, UUID customer contacts without login accounts, agreed commercial totals and already issued documents.

## What Changes

- Extend Accounting pricing with exact-minute lines, global percentage discounts and explicit rounding policy; freeze newly issued invoice amounts and preserve legacy semantics.
- Keep Customers a mandatory Accounting relationship. Support the actual host customer table and its identifier type without requiring authentication identities or adding an accounting-customers connector.
- Add transaction composition for host-owned project links and receipt confirmation for external composed delivery. Preserve authorization, version checks, bounded queries and failure recovery.
- Preserve an issued invoice's recipient and payment metadata. Hosts archive the final PDF and supply those exact bytes on subsequent reads and delivery; source adoption does not migrate existing documents.
- Add the optional installable accounting-swiss-qr capability using the approved SwissQRBill library. Validate structured addresses, amounts, IBAN and references before rendering.
- Adopt the source in SiniGest: approved preparation to one linked invoice, visible discounts, QR PDF in the existing Drive/review/send workflow, full-payment confirmation through Accounting's balance.

## Capabilities

### New Capabilities

None. The QR relationship belongs to the existing Plugins capability.

### Modified Capabilities

- `plugins`: Accounting pricing, customer persistence, issued invoice consistency, host composition and Swiss QR connector.

## Impact

Registry owns this change, its plugin requirements, source, distribution, showroom and tests. Affected items are accounting, accounting-storage, accounting-pdf and a new accounting-swiss-qr connector; Products and Mailing remain existing optional connectors. SwissQRBill, PDFKit and pdf-lib are pinned dependencies of the QR capability, not of the base browser plugin.

SiniGest owns adoption, project linkage, issuer configuration, additive migrations, permissions, reports, delivery, financial validation and agent operations. Its existing workflow specs and adoption records will be updated in its dedicated worktree; no Template change is required. Other customers are impact-reviewed, not automatically updated.

Confirmed by Elias in this chat on 2026-12-03: implement Accounting as the durable engine; retain SiniGest's business workflow; Customers mandatory; extract a generic Prestations plugin later; install the separate Swiss QR capability for Swiss hosts. CAMT, bLink, Bexio, credits and a generic Prestations plugin are outside this implementation. No push, deployment, real issuance or payment is authorized. SIX portal validation is pending because Elias has no account; missing verified issuer banking configuration must block real issuance.

Acceptance references: the reviewed architecture report and SiniGest issue 45. The reference Excel requires CHF 3158.25 net + CHF 255.80 tax = CHF 3414.05; this is the selected host policy, not a universal tax rule.
