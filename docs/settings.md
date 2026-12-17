# Company settings

Install `@forge/settings` for the company form and its validated model. Supply a locale, a company, and an asynchronous onSave that rejects failed or stale writes. The host authenticates administrators and checks the current revision inside the write transaction. Only show the public hint when publishing contact information.

Use publicContact(company) to build Contact and footer props. Read the company separately from payment storage. Keep site branding and initial defaults in the host.

Click a field or Edit to edit in place. Save shows the draft while pending. A failed save keeps the draft for retry. Cancel restores the last confirmed values. Render controls.header inside a connected form to share the inline save and cancel actions.

## Accounting

Install `@forge/accounting-settings` to add the optional billing section. It depends only on Settings and exports issuer and issuerAddress for Accounting. Render AccountingSettings from section.render. Store the normalized IBAN, terms, actor, time and accountingIssuer(company) together on confirmation. Validate paymentSchema and the company revision on the server. Use verifiedPayment against the current company before issuing. Keep issued snapshots immutable. Confirmation records a manual check, not bank ownership.

The demos at /settings and /connectors/accounting-settings reset on reload.
