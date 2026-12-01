import { z } from "zod";

export const accountingLineSchema = z.object({
  description: z.string().trim().min(1).max(2000),
  quantityMilli: z.int().min(1).max(10_000_000),
  unit: z.string().trim().max(40),
  priceMinor: z.int().min(0).max(2_147_483_647),
  discountBps: z.int().min(0).max(10000),
  taxBps: z.int().min(0).max(10000),
});
export const documentFields = z.object({
  title: z.string().trim().min(1).max(200),
  date: z.iso.date(),
  terms: z.string().trim().max(5000),
  notes: z.string().trim().max(5000),
  lines: z.array(accountingLineSchema).max(200),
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
// Half-up rounding, once for the discounted line and once for its tax.
function rounded(n: bigint, d: bigint) {
  return Number((n + d / 2n) / d);
}
export function lineAmounts(line: AccountingLine) {
  const net = rounded(
    BigInt(line.priceMinor) * BigInt(line.quantityMilli) * BigInt(10000 - line.discountBps),
    10_000_000n,
  );
  const tax = rounded(BigInt(net) * BigInt(line.taxBps), 10_000n);
  return { net, tax, gross: net + tax };
}
export function documentTotals(
  lines: readonly AccountingLine[],
  currency: string,
  roundFinal = true,
) {
  let net = 0,
    gross = 0;
  const rates = new Map<number, number>();
  for (const line of lines) {
    const amounts = lineAmounts(line);
    net += amounts.net;
    gross += amounts.gross;
    rates.set(line.taxBps, (rates.get(line.taxBps) ?? 0) + amounts.tax);
  }
  const adjustment = roundFinal && currency === "CHF" ? Math.floor((gross + 2) / 5) * 5 - gross : 0;
  return {
    net,
    gross: gross + adjustment,
    adjustment,
    taxes: [...rates].sort(([a], [b]) => a - b).map(([rate, amount]) => ({ rate, amount })),
  };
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
