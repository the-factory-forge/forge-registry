import { z } from "zod";

import { addressLines, type Company } from "@/components/plugins/settings/model";
function validIban(value: string) {
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(value)) return false;
  let remainder = 0;
  for (const char of value.slice(4) + value.slice(0, 4)) {
    const digit = parseInt(char, 36);
    remainder = (remainder * (digit >= 10 ? 100 : 10) + digit) % 97;
  }
  return remainder === 1;
}
export const paymentSchema = z
  .object({
    iban: z
      .string()
      .max(64)
      .transform((value) => value.replace(/\s/g, "").toUpperCase())
      .refine(validIban),
    terms: z.string().trim().min(1).max(5000),
    confirmed: z.literal(true),
  })
  .strict();
export type Payment = Pick<z.output<typeof paymentSchema>, "iban" | "terms">;
export function accountingIssuer(company: Company) {
  return { issuer: company.name, issuerAddress: addressLines(company).join("\n") };
}
export type ConfirmedPayment = Payment & ReturnType<typeof accountingIssuer>;
export function verifiedPayment(company: Company, payment: ConfirmedPayment | null) {
  const current = accountingIssuer(company);
  return payment &&
    payment.issuer === current.issuer &&
    payment.issuerAddress === current.issuerAddress
    ? payment
    : null;
}
