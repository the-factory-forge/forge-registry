import { z } from "zod";

export const accountingLineSchema = z.object({
  description: z.string().trim().min(1).max(2000),
  quantityMilli: z.int().min(1).max(1_000_000_000),
  billableMinutes: z.int().min(0).max(100_000).optional(),
  collaboratorId: z.string().trim().min(1).max(200).optional(),
  section: z.string().trim().max(300).optional(),
  unit: z.string().trim().max(64),
  priceMinor: z.int().min(0).max(2_147_483_647),
  discountBps: z.int().min(0).max(10000),
  taxBps: z.int().min(0).max(10000),
});
export const pricingPolicySchema = z.object({
  defaultTaxBps: z.int().min(0).max(10000).optional(),
  discountBps: z.int().min(0).max(10000).optional(),
  taxRounding: z.enum(["line", "rate", "rate-chf-0.05"]).optional(),
  roundFinal: z.boolean().optional(),
});
export type PricingPolicy = z.output<typeof pricingPolicySchema>;
export const documentFields = z.object({
  title: z.string().trim().min(1).max(200),
  date: z.iso.date(),
  terms: z.string().trim().max(5000),
  notes: z.string().trim().max(5000),
  lines: z
    .array(accountingLineSchema)
    .refine(
      (lines) => new TextEncoder().encode(JSON.stringify(lines)).byteLength <= 2_000_000,
      "Document lines exceed the 2 MB content limit",
    ),
  pricing: pricingPolicySchema.optional(),
});
export type AccountingLine = z.output<typeof accountingLineSchema>;
export function emptyLine(): AccountingLine {
  return {
    description: "",
    quantityMilli: 1000,
    unit: "",
    priceMinor: 0,
    discountBps: 0,
    taxBps: 0,
  };
}
function safeMinor(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("AMOUNT_TOO_LARGE");
  return value;
}
// Half-up rounding, once for the discounted line and once for its tax.
function rounded(n: bigint, d: bigint) {
  return safeMinor(Number((n + d / 2n) / d));
}
export function lineAmounts(line: AccountingLine) {
  const net = rounded(
    BigInt(line.priceMinor) *
      BigInt(line.billableMinutes ?? line.quantityMilli) *
      BigInt(10000 - line.discountBps),
    line.billableMinutes === undefined ? 10_000_000n : 600_000n,
  );
  const tax = rounded(BigInt(net) * BigInt(line.taxBps), 10_000n);
  return { net, tax, gross: safeMinor(net + tax) };
}
export function documentTotals(
  lines: readonly AccountingLine[],
  currency: string,
  policy: boolean | PricingPolicy = true,
) {
  const options =
    typeof policy === "boolean" ? { roundFinal: policy } : pricingPolicySchema.parse(policy);
  const amounts = lines.map(lineAmounts);
  const subtotal = amounts.reduce((sum, line) => safeMinor(sum + line.net), 0);
  const discount = rounded(BigInt(subtotal) * BigInt(options.discountBps ?? 0), 10000n);
  // Allocate the exact discount, including remainder cents, before calculating each tax base.
  const allocations = amounts.map(({ net }, index) => ({
    index,
    amount: subtotal ? Math.floor(Number((BigInt(net) * BigInt(discount)) / BigInt(subtotal))) : 0,
    remainder: subtotal ? (BigInt(net) * BigInt(discount)) % BigInt(subtotal) : 0n,
  }));
  let remaining = discount - allocations.reduce((sum, entry) => sum + entry.amount, 0);
  for (const entry of [...allocations].sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  )) {
    if (remaining-- > 0) entry.amount++;
  }
  const rates = new Map<number, { net: number; tax: number }>();
  for (const [i, line] of lines.entries()) {
    const net = amounts[i].net - allocations[i].amount;
    const group = rates.get(line.taxBps) ?? { net: 0, tax: 0 };
    group.net += net;
    group.tax += rounded(BigInt(net) * BigInt(line.taxBps), 10000n);
    rates.set(line.taxBps, group);
  }
  const taxes = [...rates]
    .sort(([a], [b]) => a - b)
    .map(([rate, group]) => {
      const step = options.taxRounding === "rate-chf-0.05" && currency === "CHF" ? 5 : 1;
      const amount =
        !options.taxRounding || options.taxRounding === "line"
          ? group.tax
          : rounded(BigInt(group.net) * BigInt(rate), BigInt(10000 * step)) * step;
      return { rate, amount };
    });
  const net = subtotal - discount;
  const gross = safeMinor(net + taxes.reduce((sum, tax) => safeMinor(sum + tax.amount), 0));
  const adjustment =
    (options.roundFinal ?? true) && currency === "CHF"
      ? Math.floor(safeMinor(gross + 2) / 5) * 5 - gross
      : 0;
  return {
    net,
    discount,
    gross: safeMinor(gross + adjustment),
    adjustment,
    taxes,
  };
}
export type AccountingTotals = ReturnType<typeof documentTotals>;
export function lineQuantityParts(line: AccountingLine, locale: string) {
  const minutes = line.billableMinutes;
  if (minutes !== undefined)
    return {
      value: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`,
      unit: "h",
    };
  return {
    value: new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(
      line.quantityMilli / 1000,
    ),
    unit: line.unit,
  };
}
export function lineQuantity(line: AccountingLine, locale: string) {
  const { value, unit } = lineQuantityParts(line, locale);
  return value + " " + unit;
}
export function moneyFormatter(currency: string, locale: string) {
  const format = new Intl.NumberFormat(locale, { style: "currency", currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  const amount = new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return {
    digits,
    format: (minor: number) => format.format(minor / 10 ** digits),
    formatAmount: (minor: number) => amount.format(minor / 10 ** digits),
  };
}
