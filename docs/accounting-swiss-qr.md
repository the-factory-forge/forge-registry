# Accounting–Swiss QR

Install `shadcn add @forge/accounting-swiss-qr` in Swiss hosts that need a payment sheet. Customers and Accounting remain required. This optional connector adds the server renderer, PDF dependencies and notices; it adds no bank transport, credentials, auth accounts or runtime toggle. The [showroom](/connectors/accounting-swiss-qr) uses public demonstration data, never a real invoice.

## Issue and render

Configure a verified **creditor** account and structured address separately from customer banking fields. Supply a structured **debtor** address for the billed recipient. This initial capability supports CHF and CH/LI addresses. It requires a positive invoice amount up to CHF 999,999,999.99. Zero-value documents do not create a payment request.

```ts
import {
  validateSwissQrPayment,
  renderSwissQrInvoice,
} from "@/components/connectors/accounting-swiss-qr/server";

// Inside the host's trusted prepareIssue callback:
const payment = validateSwissQrPayment(
  {
    scheme: "swiss-qr-v1",
    creditor: { name, address, buildingNumber, zip, city, country: "CH", account },
    debtor: structuredBillingAddress,
    reference,
  },
  invoice.currency,
  calculatedTotals.gross,
);
return { recipient: projectRecipient, payment };

// Invoice service renderer; uses only the issued payment snapshot:
const renderPdf = (issued) => renderSwissQrInvoice(issued, labels, printLogo);
```

An ordinary IBAN accepts no reference (NON) or a valid ISO 11649 creditor reference (SCOR). A QR-IBAN requires a valid 27-digit QRR. Do not invent a bank-assigned QR account or change a real invoice's reference after issue. The host owns the reference allocation and issuer verification. Missing/invalid settings must reject issuance while preserving the saved draft. Map validation errors to the responsible form fields rather than exposing an opaque server failure.

Store the validated object in `issued.payment`, never read current bank settings while rendering. The renderer takes the issued monetary snapshot, creates the normal Accounting PDF, then appends an A4 payment sheet with the 210 × 105 mm section at the bottom. Archive those final bytes through host storage and use them in reviewed delivery. A later partial payment does not rewrite the original issued document or QR amount.

## Production bundling

The receipt and payment section use embedded regular and bold Liberation Sans,
one of the fonts permitted by SIX section 3.4. This preserves the full character
set accepted by the address validator in both the printed text and the QR payload.
The font data and license are shipped by `accounting-pdf`; retain its `pdf/NOTICE.md`.
No runtime font download or system font installation is required.

The PDF engines read font and Unicode files relative to their installed modules.
Hosts must preserve those files in the deployed server output. For Nitro 3,
SiniGest verifies `traceDeps: ["@react-pdf/renderer", "swissqrbill", "pdfkit"]`
in a production-built issuance journey. A successful development render alone
is insufficient; verify the generated PDF from the production server.

## Validation and limits

SwissQRBill 4.4.4 is a renderer, not the complete trust-boundary validator. The connector rejects its observed acceptance gaps: NaN/non-finite or negative amounts, empty/whitespace-only creditor names and invalid SCOR checksums. It also checks integer minor units and amount limits, structured addresses, IBAN checksums, QRR checksums, currency and account/reference compatibility before generating the PDF.

`tests/accounting-swiss-qr.test.mjs` covers valid QRR/SCOR/NON, the invalid cases and the two-page A4 composition. Set `QR_ARTIFACT_DIR` to retain generated fixtures for independent raster decoding and print inspection. The showroom PDF comes from that same connector fixture. Package versions are pinned and the shipped [notices](../registry/components/connectors/accounting-swiss-qr/NOTICE.md) retain the embedded Nayuki notice.

SIX's [implementation guidelines](https://www.six-group.com/dam/download/banking-services/standardization/qr-bill/ig-qr-bill-v2.4-en.pdf) define the payment format. Independent PDF decoding and geometry checks do not constitute SIX certification. Official portal validation, printing at 100% and a scan with the target banking application remain required acceptance work before live issuance; no payment should be submitted as a test. Development does not require a SIX account.
