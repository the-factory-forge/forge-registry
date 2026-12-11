import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import test from "node:test";

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createServer } from "vite";

await test("Accounting PDF hierarchy, tax columns, frozen totals and drafts", async (t) => {
  const vite = await createServer({
    configFile: false,
    resolve: { tsconfigPaths: true },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const { documentTotals } = await vite.ssrLoadModule(
    "/registry/components/plugins/accounting/pricing.ts",
  );
  const { renderSwissQrInvoice } = await vite.ssrLoadModule(
    "/registry/components/connectors/accounting-swiss-qr/server.ts",
  );
  const { renderInvoicePdf } = await vite.ssrLoadModule(
    "/registry/components/plugins/accounting/pdf/render.server.tsx",
  );
  const lines = [
    {
      description: "Leak inspection\nAlex Example",
      section: "Kitchen visit · Labour",
      quantityMilli: 1000,
      unit: "h",
      priceMinor: 10000,
      discountBps: 0,
      taxBps: 810,
    },
  ];
  const pricing = { discountBps: 500, taxRounding: "rate", roundFinal: false };
  const invoice = {
    number: 42,
    currency: "CHF",
    locale: "en-CH",
    token: "layout-fixture",
    issuedAt: "2026-12-10T10:00:00Z",
    issuer: "Example Company",
    issuerAddress: "Example Street 1\n1000 Lausanne",
    recipient: { id: "example", name: "Example Client", email: "client@example.test" },
    content: {
      title: "EXAMPLE - DO NOT PAY",
      date: "2026-12-10",
      dueDate: "2027-01-09",
      terms: "Example payment terms.",
      notes: "",
      lines,
      pricing,
    },
    totals: documentTotals(lines, "CHF", pricing),
  };
  async function render(name, value, options) {
    const bytes = await renderInvoicePdf(
      value,
      { tax: "TVA", taxAmount: "Tax amount", net: "Net total", gross: "Gross total" },
      undefined,
      options,
    );
    const loading = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
    const pdf = await loading.promise;
    const items = [];
    try {
      for (let i = 1; i <= pdf.numPages; i++)
        items.push(
          ...(await (await pdf.getPage(i)).getTextContent()).items.filter(
            (item) => "str" in item && item.str.trim(),
          ),
        );
    } finally {
      await loading.destroy();
    }
    if (process.env.ACCOUNTING_PDF_ARTIFACT_DIR) {
      await mkdir(process.env.ACCOUNTING_PDF_ARTIFACT_DIR, { recursive: true });
      await writeFile(`${process.env.ACCOUNTING_PDF_ARTIFACT_DIR}/${name}.pdf`, bytes);
    }
    return { text: items.map((item) => item.str).join(" "), items };
  }
  const single = await render("single-rate", invoice);
  assert.doesNotMatch(single.text, /TVA/);
  assert.match(single.text, /Document discount: 5%/);
  assert.match(single.text, /Tax amount 8\.1%/);
  assert.ok(single.text.indexOf("Leak inspection") < single.text.indexOf("Kitchen visit"));
  assert.ok(single.text.indexOf("Kitchen visit") < single.text.indexOf("Alex Example"));
  const netLabel = single.items.find((item) => item.str === "Net total");
  const netAmount = single.items.find((item) => item.str === "CHF 95.00");
  const grossLabel = single.items.find((item) => item.str === "Gross total");
  const grossAmount = single.items.find((item) => item.str === "CHF 102.70");
  assert.ok(netLabel && netAmount && grossLabel && grossAmount);
  assert.ok(netAmount.transform[4] > netLabel.transform[4]);
  assert.equal(netLabel.transform[4], grossLabel.transform[4]);
  const quantityLabel = single.items.find((item) => item.str === "Quantity");
  const quantityValue = single.items.find((item) => item.str === "1 h");
  assert.ok(quantityLabel && quantityValue);
  assert.ok(Math.abs(quantityLabel.transform[4] - netLabel.transform[4]) < 0.1);
  assert.ok(Math.abs(quantityValue.transform[4] - netLabel.transform[4]) < 0.1);
  assert.ok(grossAmount.height > netAmount.height);

  const mixedLines = [
    ...lines,
    { ...lines[0], description: "Supplies", section: undefined, taxBps: 260 },
  ];
  const mixed = await render("mixed-rates", {
    ...invoice,
    content: { ...invoice.content, lines: mixedLines },
    totals: documentTotals(mixedLines, "CHF", pricing),
  });
  assert.match(mixed.text, /TVA/);
  assert.match(mixed.text, /Tax amount 2\.6%/);
  assert.match(mixed.text, /Tax amount 8\.1%/);
  const frozen = await render("frozen-totals", {
    ...invoice,
    content: { ...invoice.content, pricing: { ...pricing, discountBps: 0 } },
  });
  assert.match(frozen.text, /CHF 102\.70/);
  const address = {
    name: "Ștefan Țurcan",
    address: "Rue des Érables",
    buildingNumber: "4",
    zip: "1000",
    city: "Lausanne",
    country: "CH",
  };
  const unicode = {
    ...invoice,
    issuer: address.name,
    recipient: { ...invoice.recipient, name: "Zoë Dvořák" },
    payment: {
      scheme: "swiss-qr-v1",
      creditor: { ...address, account: "CH9300762011623852957" },
      debtor: { ...address, name: "Zoë Dvořák" },
    },
  };
  const unicodeBytes = await renderSwissQrInvoice(unicode);
  const unicodeLoading = getDocument({ data: new Uint8Array(unicodeBytes) });
  const unicodePdf = await unicodeLoading.promise;
  try {
    for (let number = 1; number <= unicodePdf.numPages; number++) {
      const text = (await (await unicodePdf.getPage(number)).getTextContent()).items
        .filter((item) => "str" in item)
        .map((item) => item.str)
        .join(" ");
      assert.match(text, /Ștefan Țurcan/);
      assert.match(text, /Zoë Dvořák/);
    }
  } finally {
    await unicodeLoading.destroy();
  }
  if (process.env.ACCOUNTING_PDF_ARTIFACT_DIR)
    await writeFile(`${process.env.ACCOUNTING_PDF_ARTIFACT_DIR}/unicode-qr.pdf`, unicodeBytes);
  const draft = await render("draft", invoice, { draft: true });
  assert.doesNotMatch(draft.text, /INV-00042/);
  assert.match(draft.text, /Invoice · Draft/);
  assert.match(single.text, /INV-00042/);
});
