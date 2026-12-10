import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import test from "node:test";

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createServer } from "vite";

await test("Accounting PDFs preserve long content, every line and page footers", async (t) => {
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
  const { renderSwissQrInvoice } = await load("connectors/accounting-swiss-qr/server.ts");
  const lines = Array.from({ length: 201 }, (_, index) => ({
    ...emptyLine(),
    description: `SERVICE_${String(index + 1).padStart(3, "0")}\nDETAIL_${String(index + 1).padStart(3, "0")}`,
    section: `CONTEXT_${String(index + 1).padStart(3, "0")}`,
    quantityMilli: (index + 1) * 1000,
    unit: `Q_${String(index + 1).padStart(3, "0")}`,
    priceMinor: index === 0 ? 315825 : 10000 + index * 101,
    taxBps: 810,
  }));
  const pricing = { taxRounding: "rate-chf-0.05", roundFinal: false };
  const amount = new Intl.NumberFormat("en-CH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const address = {
    name: "Example Company",
    address: "Example Street",
    buildingNumber: "1",
    zip: "1000",
    city: "Lausanne",
    country: "CH",
  };
  const invoice = {
    number: 1,
    currency: "CHF",
    locale: "en-CH",
    token: "pagination-fixture",
    issuedAt: "2026-12-03T10:00:00Z",
    issuer: "Example Company",
    issuerAddress: "Example Street 1\n1000 Lausanne",
    recipient: { id: "example", name: "Example Client", email: "client@example.test" },
    content: {
      title: "EXAMPLE - DO NOT PAY",
      date: "2026-12-03",
      dueDate: "2027-01-02",
      terms: "30 days",
      notes: "",
      lines,
      pricing,
    },
    totals: documentTotals(lines, "CHF", pricing),
    payment: {
      scheme: "swiss-qr-v1",
      creditor: { ...address, account: "CH9300762011623852957" },
      debtor: { ...address, name: "Example Client" },
    },
  };
  const longDescription =
    ("START_DESCRIPTION\n" + "service details\n".repeat(150)).slice(0, 1985) + "END_DESCRIPTION";
  const longNotes = ("START_NOTES " + "additional notes ".repeat(400)).slice(0, 4991) + "END_NOTES";
  assert.equal(longDescription.length, 2000);
  assert.equal(longNotes.length, 5000);
  const offer = {
    ...invoice,
    roundFinal: false,
    content: {
      ...invoice.content,
      validUntil: "2027-01-02",
      lines: [{ ...lines[0], description: longDescription }],
      notes: longNotes,
    },
  };
  const logo =
    "data:image/png;base64," +
    (await readFile("public/showroom/offers/sender-logo.png")).toString("base64");
  for (const [name, bytes, markers, minimumPages] of [
    [
      "invoice",
      await renderInvoicePdf(invoice, undefined, logo),
      lines.flatMap((line) => [line.section, ...line.description.split("\n")]),
      3,
    ],
    [
      "offer",
      await renderOfferPdf(offer),
      ["START_DESCRIPTION", "END_DESCRIPTION", "START_NOTES", "END_NOTES"],
      2,
    ],
    [
      "swiss-qr",
      await renderSwissQrInvoice(invoice),
      [...lines.flatMap((line) => [line.section, ...line.description.split("\n")]), "CH93"],
      4,
    ],
  ]) {
    const loading = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
    const pdf = await loading.promise;
    try {
      assert.ok(pdf.numPages >= minimumPages, name);
      const text = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const height = page.getViewport({ scale: 1 }).height;
        for (const item of content.items)
          if ("str" in item && item.str.trim()) {
            assert.ok(
              item.transform[5] >= 0 && item.transform[5] <= height,
              `${name}: text outside page ${pageNumber}`,
            );
          }
        const pageText = content.items
          .flatMap((item) => ("str" in item ? [item.str] : []))
          .join(" ");
        if (name !== "offer") {
          for (const marker of pageText.matchAll(/(?:CONTEXT|DETAIL)_(\d{3})/g))
            assert.ok(
              pageText.includes(`SERVICE_${marker[1]}`),
              `${name}: orphaned line context on page ${pageNumber}`,
            );
          for (const marker of pageText.matchAll(/Q_(\d{3})/g))
            assert.ok(
              pageText.includes(`SERVICE_${marker[1]}`),
              `${name}: orphaned numeric cells on page ${pageNumber} for service ${marker[1]}`,
            );
          for (const marker of pageText.matchAll(/SERVICE_(\d{3})/g)) {
            const position = Number(marker[1]);
            const line = lines[position - 1];
            assert.ok(pageText.includes(`${position} Q_${marker[1]}`));
            assert.ok(pageText.includes(amount.format(line.priceMinor / 100)));
            assert.ok(pageText.includes(amount.format((position * line.priceMinor) / 100)));
          }
        }
        if (name !== "swiss-qr" || pageNumber < pdf.numPages)
          assert.ok(
            pageText.includes(`${pageNumber} / ${pdf.numPages - (name === "swiss-qr" ? 1 : 0)}`),
            `${name}: footer on page ${pageNumber}`,
          );
        text.push(pageText);
      }
      const joined = text.join(" ").replaceAll(/\s+/g, " ");
      for (const marker of markers)
        assert.ok(joined.includes(marker), `${name}: missing ${marker}`);
      if (name === "offer")
        assert.ok(
          text.findIndex((page) => page.includes("END_DESCRIPTION")) >
            text.findIndex((page) => page.includes("START_DESCRIPTION")),
          "Long multiline descriptions must continue across pages",
        );
      if (name !== "offer") assert.ok(joined.includes(amount.format(invoice.totals.gross / 100)));
    } finally {
      await loading.destroy();
    }
    if (process.env.ACCOUNTING_PDF_ARTIFACT_DIR) {
      await mkdir(process.env.ACCOUNTING_PDF_ARTIFACT_DIR, { recursive: true });
      await writeFile(`${process.env.ACCOUNTING_PDF_ARTIFACT_DIR}/${name}.pdf`, bytes);
    }
  }
});
