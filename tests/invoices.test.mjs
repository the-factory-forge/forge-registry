import assert from "node:assert/strict";
import test from "node:test";

import { createServer } from "vite";
await test("Accounting applies one final adjustment and preserves historical issued offers", async (t) => {
  const vite = await createServer({
    configFile: false,
    resolve: { tsconfigPaths: true },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const load = (file) => vite.ssrLoadModule("/registry/components/plugins/accounting/" + file);
  const { documentTotals, emptyLine, moneyFormatter } = await load("pricing.ts");
  for (const [currency, locale, minor, expected] of [
    ["CHF", "en-US", 149000, "1,490.00"],
    ["CHF", "de-DE", 149000, "1.490,00"],
    ["JPY", "en-US", 1490, "1,490"],
    ["KWD", "en-US", 1490, "1.490"],
  ]) {
    assert.equal(moneyFormatter(currency, locale).formatAmount(minor), expected);
  }
  assert.match(moneyFormatter("CHF", "en-US").format(149000), /CHF/);
  const { emptyOffer, issueOffer, offerRow } = await load("offers/model.ts");
  const {
    newInvoiceInput,
    reviseInvoice,
    changeInvoicePayment,
    invoiceBalance,
    overdueInvoice,
    invoiceRow,
    formatInvoiceNumber,
  } = await load("invoices/model.ts");
  const { renderInvoicePdf } = await load("pdf/render.server.tsx");
  const { createInvoiceMailer } = await vite.ssrLoadModule(
    "/registry/components/connectors/accounting-mailing/server.ts",
  );
  const line = (priceMinor) => ({ ...emptyLine(), description: "Development", priceMinor });
  for (const [raw, gross, adjustment] of [
    [74589, 74590, 1],
    [74587, 74585, -2],
    [74590, 74590, 0],
    [1, 0, -1],
    [3, 5, 2],
  ]) {
    assert.deepEqual(documentTotals([line(raw)], "CHF"), {
      net: raw,
      discount: 0,
      gross,
      adjustment,
      taxes: [{ rate: 0, amount: 0 }],
    });
    assert.equal(documentTotals([line(raw)], "EUR").gross, raw);
  }
  assert.equal(documentTotals([line(2), line(2)], "CHF").gross, 5);
  const content = {
    ...emptyOffer("2026-01-01"),
    title: "Accepted terms",
    lines: [{ ...line(69000), taxBps: 810 }],
  };
  const recipient = { id: "a", name: "Ada", email: "ada@example.test", city: "Geneva" };
  const offer = issueOffer(
    { id: "offer", number: 17, customerId: "a", version: 1, draft: content, currency: "CHF" },
    recipient,
    { token: "one", locale: "en-CH", issuer: "Studio", issuedAt: "2026-01-01T00:00:00Z" },
  );
  assert.equal(offerRow(offer, recipient).gross, 74590);
  const { roundFinal: _, ...legacy } = offer.issued;
  assert.equal(offerRow({ ...offer, issued: legacy }, recipient).gross, 74589);
  const draft = newInvoiceInput("2026-12-20", {
    ...offer,
    status: "accepted",
    draft: { ...content, title: "Unissued revision" },
  });
  assert.equal(draft.title, "Accepted terms");
  assert.equal(draft.dueDate, "2027-01-19");
  const initial = {
    id: "invoice",
    number: 5,
    currency: "CHF",
    customerId: "a",
    version: 1,
    payments: [],
    sourceOfferId: "offer",
    issued: null,
    content: draft,
    sentAt: null,
  };
  assert.equal(formatInvoiceNumber(initial.number), "INV-00005");
  assert.throws(
    () => changeInvoicePayment(initial, "first", { amountMinor: 100, date: draft.date }, "add"),
    /NOT_ISSUED/,
  );
  const issued = reviseInvoice(initial, draft, {
    customer: recipient,
    issuer: "Studio",
    locale: "en-CH",
    token: "invoice-token",
    issuedAt: "2026-12-20T00:00:00Z",
  });
  const address = {
    name: "Client B",
    email: "b@example.test",
    street: "Rue du Parc",
    number: "8",
    postal: "1950",
    city: "Sion",
    country: "",
    complement: "",
  };
  const redirected = reviseInvoice(
    initial,
    { ...draft, address },
    {
      customer: recipient,
      issuer: "Studio",
      locale: "fr-CH",
      token: "address-test",
      issuedAt: "2026-12-20T00:00:00Z",
    },
  );
  assert.equal(redirected.issued.recipient.email, address.email);
  assert.equal(redirected.customerId, recipient.id);
  assert.equal(redirected.issued.recipient.street, "Rue du Parc 8");
  assert.equal(issued.issued.recipient.email, recipient.email);
  await t.test("Changing only the email keeps the company and its QR billing contact", () => {
    const customer = {
      ...recipient,
      companyName: address.name,
      street: "Rue du Parc 8",
      city: "1950 Sion",
      addressComplement: null,
    };
    const issue = {
      customer,
      payment: { debtor: { name: customer.companyName } },
      issuer: "Studio",
      locale: "fr-CH",
      token: "company",
      issuedAt: "2026-12-20T00:00:00Z",
    };
    const original = reviseInvoice(initial, draft, issue);
    const correction = { ...issue, token: "company-updated" };
    const updated = reviseInvoice(original, { ...draft, address }, correction);
    assert.deepEqual(updated.issued.recipient, { ...customer, email: address.email });
    assert.deepEqual(updated.issued.payment, issue.payment);
    assert.throws(
      () => reviseInvoice(original, { ...draft, address: { ...address, number: "9" } }, correction),
      /RECIPIENT_PAYMENT_MISMATCH/,
    );
  });
  const partial = changeInvoicePayment(
    issued,
    "first",
    { amountMinor: 20000, date: draft.date },
    "add",
  );
  assert.equal(invoiceBalance(partial).outstanding, 54590);
  assert.equal(overdueInvoice(invoiceRow(partial, recipient), draft.dueDate), false);
  assert.equal(overdueInvoice(invoiceRow(partial, recipient), "2027-01-20"), true);
  const settled = changeInvoicePayment(
    partial,
    "first",
    { amountMinor: 74590, date: draft.date },
    "edit",
  );
  assert.equal(invoiceBalance(settled).status, "paid");
  assert.throws(
    () => changeInvoicePayment(settled, "extra", { amountMinor: 1, date: draft.date }, "add"),
    /OVERPAYMENT/,
  );
  assert.equal(
    invoiceBalance(changeInvoicePayment(settled, "first", null, "remove")).status,
    "open",
  );
  const bytes = await renderInvoicePdf(issued.issued);
  const mail = createInvoiceMailer({
    brand: { name: "Studio" },
    deliver: async (message) => {
      assert.equal(message.to, recipient.email);
      assert.equal(message.id, "invoice/invoice-token");
      assert.match(message.text, /INV-00005/);
      assert.deepEqual(message.attachments[0].content, bytes);
    },
  });
  await mail(issued.issued, bytes);
});
