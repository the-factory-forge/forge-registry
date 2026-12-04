import assert from "node:assert/strict";
import test from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

await test("commercial documents accept 201 lines and reject oversized content", async (t) => {
  const vite = await createServer({
    configFile: false,
    resolve: { tsconfigPaths: true },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const load = (file) => vite.ssrLoadModule("/registry/components/plugins/accounting/" + file);
  const { emptyLine } = await load("pricing.ts");
  const { offerInputSchema } = await load("offers/model.ts");
  const { invoiceInputSchema, reviseInvoice } = await load("invoices/model.ts");
  const content = {
    title: "Large document",
    date: "2026-12-03",
    validUntil: "2027-01-02",
    dueDate: "2027-01-02",
    terms: "",
    notes: "",
    lines: Array.from({ length: 201 }, (_, i) => ({
      ...emptyLine(),
      description: `SERVICE_${i + 1}`,
      priceMinor: 100,
    })),
  };
  for (const schema of [offerInputSchema, invoiceInputSchema]) {
    assert.equal(schema.parse(content).lines.length, 201);
    const oversized = Array.from({ length: 1100 }, () => ({
      ...emptyLine(),
      description: "x".repeat(2000),
    }));
    assert.equal(schema.safeParse({ ...content, lines: oversized }).success, false);
    const multibyte = Array.from({ length: 600 }, () => ({
      ...emptyLine(),
      description: "漢".repeat(1900),
    }));
    assert.equal(schema.safeParse({ ...content, lines: multibyte }).success, false);
    assert.equal(
      schema.safeParse({ ...content, lines: [{ ...emptyLine(), description: "x".repeat(2001) }] })
        .success,
      false,
    );
  }
  const input = invoiceInputSchema.parse(content);
  const invoice = reviseInvoice(
    {
      id: "fixture",
      number: 1,
      customerId: "contact",
      currency: "CHF",
      version: 1,
      sourceOfferId: null,
      content: input,
      issued: null,
      sentAt: null,
      payments: [],
    },
    input,
    {
      customer: { id: "contact", name: "Example", email: "example@example.test" },
      issuer: "Example Company",
      locale: "en-CH",
      token: "fixture",
      issuedAt: "2026-12-03T10:00:00Z",
    },
  );
  assert.equal(invoice.issued.content.lines.length, 201);
  assert.equal(invoice.issued.totals.net, 20100);
  const { InvoiceEditor } = await load("invoices/editor.tsx");
  const { ActionToastProvider } = await vite.ssrLoadModule("/registry/components/action-toast.tsx");
  const html = renderToStaticMarkup(
    createElement(
      ActionToastProvider,
      null,
      createElement(InvoiceEditor, {
        invoice: { ...invoice, issued: null },
        customers: [invoice.issued.recipient],
        today: content.date,
        currency: "CHF",
        locale: "en-CH",
        backHref: "/invoices",
        getCustomerHref: () => "/customers/contact",
        onSave: async () => {},
      }),
    ),
  );
  assert.ok(html.includes("SERVICE_201"));
  const add = html.match(/<button[^>]*aria-label="Add line"[^>]*>/);
  assert.ok(add, "the shared editor must keep its add action");
  assert.doesNotMatch(add[0], /\bdisabled(?:=|\s|>)/, "a valid large document remains editable");
});
