import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import test from "node:test";

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createServer } from "vite";

await test("printed Accounting and Swiss QR names preserve permitted extended Latin characters", async (t) => {
  const vite = await createServer({
    configFile: false,
    resolve: { tsconfigPaths: true },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const load = (file) => vite.ssrLoadModule("/registry/components/" + file);
  const { emptyLine, documentTotals } = await load("plugins/accounting/pricing.ts");
  const { renderInvoicePdf, renderOfferPdf } = await load(
    "plugins/accounting/pdf/render.server.tsx",
  );
  const { renderSwissQrInvoice, validateSwissQrPayment } = await load(
    "connectors/accounting-swiss-qr/server.ts",
  );
  const creditor = "Łukasz Ștefan",
    debtor = "Dvořák Žaneta";
  const address = {
    address: "Říční",
    buildingNumber: "7",
    zip: "1000",
    city: "Lausanne",
    country: "CH",
  };
  const lines = [
    { ...emptyLine(), description: "Contrôle Šťastný", priceMinor: 95000, taxBps: 810 },
  ];
  const totals = documentTotals(lines, "CHF");
  const invoice = {
    number: 1,
    currency: "CHF",
    locale: "fr-CH",
    token: "unicode-fixture",
    issuedAt: "2026-12-04T10:00:00Z",
    issuer: creditor,
    issuerAddress: "Říční 7\n1000 Lausanne",
    recipient: { id: "example", name: debtor, email: "client@example.test" },
    content: {
      title: "EXAMPLE - DO NOT PAY",
      date: "2026-12-04",
      dueDate: "2027-01-03",
      terms: "",
      notes: "",
      lines,
    },
    totals,
    payment: validateSwissQrPayment(
      {
        scheme: "swiss-qr-v1",
        creditor: { ...address, name: creditor, account: "CH9300762011623852957" },
        debtor: { ...address, name: debtor },
        reference: "RF07202612030001",
      },
      "CHF",
      totals.gross,
    ),
  };
  const artifacts = process.env.ACCOUNTING_UNICODE_ARTIFACT_DIR;
  if (artifacts) await mkdir(artifacts, { recursive: true });
  for (const [name, bytes] of [
    ["invoice", await renderInvoicePdf(invoice)],
    [
      "offer",
      await renderOfferPdf({
        ...invoice,
        roundFinal: true,
        content: { ...invoice.content, validUntil: "2027-01-03" },
      }),
    ],
    ["swiss-qr", await renderSwissQrInvoice(invoice)],
  ]) {
    if (artifacts) await writeFile(`${artifacts}/${name}.pdf`, bytes);
    const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false });
    try {
      const pdf = await task.promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const text = (await (await pdf.getPage(i)).getTextContent()).items
          .flatMap((item) => ("str" in item ? [item.str] : []))
          .join(" ");
        assert.ok(text.includes(creditor), `${name}, page ${i}: creditor printed exactly`);
        assert.ok(text.includes(debtor), `${name}, page ${i}: debtor printed exactly`);
        if (i === 1)
          assert.ok(text.includes(lines[0].description), `${name}: service printed exactly`);
        if (name === "swiss-qr" && i === pdf.numPages) {
          assert.equal(text.split(creditor).length - 1, 2, "creditor on receipt and payment part");
          assert.equal(text.split(debtor).length - 1, 2, "debtor on receipt and payment part");
          assert.ok(text.includes("1 026.95"));
        }
      }
    } finally {
      await task.destroy();
    }
  }
});
