import assert from "node:assert/strict";
import test from "node:test";

import { createServer } from "vite";

await test("Exact minutes, document discounts, host tax policy and frozen invoice balance", async (t) => {
  const vite = await createServer({
    configFile: false,
    resolve: { tsconfigPaths: true },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const load = (path) => vite.ssrLoadModule("/registry/components/plugins/accounting/" + path);
  const { emptyLine, lineAmounts, documentTotals, accountingLineSchema } = await load("pricing.ts");
  const { reviseInvoice, invoiceBalance } = await load("invoices/model.ts");
  const line = {
    ...emptyLine(),
    description: "Work",
    priceMinor: 8500,
    billableMinutes: 61,
    quantityMilli: 1017,
    taxBps: 810,
  };
  const bulk = accountingLineSchema.parse({
    ...emptyLine(),
    description: "Bulk",
    unit: "u".repeat(64),
    quantityMilli: 1_000_000_000,
    priceMinor: 100_000_000,
  });
  assert.equal(documentTotals([bulk], "CHF", false).gross, 100_000_000_000_000);
  const maximum = { ...bulk, priceMinor: 2_147_483_647, taxBps: 10000 };
  assert.throws(() => documentTotals(Array(3).fill(maximum), "CHF"), /AMOUNT_TOO_LARGE/);
  assert.throws(
    () => documentTotals(Array(5).fill({ ...maximum, taxBps: 0 }), "CHF"),
    /AMOUNT_TOO_LARGE/,
  );
  const { editLine, readLine } = await load("line-draft.ts");
  const edited = editLine({ ...line, collaboratorId: "staff-1", section: "Visit 1" }, 2, "line");
  const restored = readLine({ ...edited, billableMinutes: "0", priceMinor: "90.00" }, 2);
  assert.equal(restored.billableMinutes, 0);
  assert.equal(accountingLineSchema.parse(restored).collaboratorId, "staff-1");
  assert.equal(restored.section, "Visit 1");
  assert.equal(lineAmounts(restored).net, 0);
  assert.equal(lineAmounts(line).net, 8642);
  assert.equal(lineAmounts({ ...line, billableMinutes: 0 }).net, 0);
  assert.equal(lineAmounts({ ...line, discountBps: 10000 }).net, 0);
  assert.equal(accountingLineSchema.safeParse({ ...line, billableMinutes: -1 }).success, false);
  assert.equal(accountingLineSchema.safeParse({ ...line, billableMinutes: 1.5 }).success, false);
  const excel = [{ ...emptyLine(), description: "Reference", priceMinor: 315825, taxBps: 810 }];
  const pricing = { taxRounding: "rate-chf-0.05", roundFinal: false };
  assert.deepEqual(documentTotals(excel, "CHF", pricing), {
    net: 315825,
    discount: 0,
    taxes: [{ rate: 810, amount: 25580 }],
    gross: 341405,
    adjustment: 0,
  });
  const discounted = documentTotals([line], "CHF", { ...pricing, discountBps: 1000 });
  assert.equal(discounted.discount, 864);
  assert.equal(discounted.net, 7778);
  assert.equal(discounted.taxes[0].amount, 630);
  const mixed = [810, 260, 0].map((taxBps) => ({
    ...emptyLine(),
    description: "Item",
    priceMinor: 1,
    taxBps,
  }));
  const mixedTotals = documentTotals(mixed, "EUR", {
    discountBps: 5000,
    taxRounding: "rate",
    roundFinal: false,
  });
  assert.equal(mixedTotals.discount, 2);
  assert.equal(mixedTotals.net, 1);
  assert.equal(documentTotals(mixed, "CHF", { ...pricing, discountBps: 10000 }).gross, 0);
  const content = {
    title: "Invoice",
    date: "2026-12-03",
    dueDate: "2027-01-03",
    terms: "",
    notes: "",
    lines: excel,
    pricing,
  };
  const draft = {
    id: "one",
    number: 1,
    customerId: "customer",
    currency: "CHF",
    version: 1,
    sourceOfferId: null,
    content,
    issued: null,
    sentAt: null,
    payments: [],
  };
  const invoice = reviseInvoice(draft, content, {
    customer: { id: "customer", name: "Customer", email: "a@example.test" },
    issuer: "Issuer",
    locale: "fr-CH",
    token: "token",
    issuedAt: "2026-12-03T12:00:00Z",
    payment: { account: "snapshot" },
  });
  assert.equal(invoiceBalance(invoice).gross, 341405);
  assert.equal(invoiceBalance({ ...invoice, content: { ...content, lines: [] } }).gross, 341405);
  const legacy = {
    ...invoice,
    issued: { ...invoice.issued, totals: undefined },
    content: { ...content, pricing: undefined },
  };
  assert.equal(invoiceBalance(legacy).gross, 341405);
  assert.throws(
    () =>
      invoiceBalance({
        ...invoice,
        payments: [{ id: "p", date: content.date, amountMinor: 341406 }],
      }),
    /OVERPAYMENT/,
  );
});
