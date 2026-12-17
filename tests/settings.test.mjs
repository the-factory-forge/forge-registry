import assert from "node:assert/strict";
import test from "node:test";

import { createServer } from "vite";
await test("Settings separates public contact from confirmed billing details", async (t) => {
  const vite = await createServer({
    configFile: false,
    resolve: { tsconfigPaths: true },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const { companySchema, publicContact } = await vite.ssrLoadModule(
    "/registry/components/plugins/settings/model.ts",
  );
  const { accountingIssuer, paymentSchema, verifiedPayment } = await vite.ssrLoadModule(
    "/registry/components/connectors/accounting-settings/model.ts",
  );
  const company = companySchema.parse({
    name: "Studio",
    street: "Rue du Lac",
    number: "5",
    zip: "1000",
    city: "Lausanne",
    country: "ch",
    phone: "+41 21 000 00 00",
    email: "info@example.test",
  });
  const input = { iban: "ch93 0076 2011 6238 5295 7", terms: "30 days", confirmed: true };
  assert.equal(paymentSchema.safeParse({ ...input, confirmed: false }).success, false);
  assert.equal(paymentSchema.safeParse({ ...input, iban: "CH0000762011623852957" }).success, false);
  const payment = { ...accountingIssuer(company), ...paymentSchema.parse(input) };
  assert.equal(payment.iban, "CH9300762011623852957");
  assert.equal(verifiedPayment({ ...company, city: "Bern" }, payment), null);
  assert.equal(verifiedPayment({ ...company, email: "other@example.test" }, payment), payment);
  assert.deepEqual(Object.keys(publicContact({ ...company, ...payment })).sort(), [
    "address",
    "email",
    "mapsEmbed",
    "mapsUrl",
    "name",
    "phone",
  ]);
});
