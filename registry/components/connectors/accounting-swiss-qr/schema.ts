import { isIBANValid, isQRIBAN, isQRReferenceValid, isSCORReferenceValid } from "swissqrbill/utils";
import { z } from "zod";

// SIX QR-bill v2.4, section 4.1.1: permitted Latin character set.
const printable = (value: string) =>
  /^[\u0020-\u007e\u00a0-\u017f\u0218-\u021b\u20ac]*$/.test(value);
const field = (length: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(length)
    .refine(printable, "Address contains characters unsupported by Swiss QR");
export const swissQrAddressSchema = z.object({
  name: field(70),
  address: field(70),
  buildingNumber: z
    .string()
    .trim()
    .max(16)
    .refine(printable, "Address contains characters unsupported by Swiss QR")
    .optional(),
  zip: field(16),
  city: field(35),
  country: z.enum(["CH", "LI"]),
});
const compact = z.string().transform((value) => value.replaceAll(/\s/g, "").toUpperCase());
export const swissQrPaymentSchema = z
  .object({
    scheme: z.literal("swiss-qr-v1"),
    creditor: swissQrAddressSchema.extend({
      account: compact.pipe(
        z
          .string()
          .regex(/^(CH|LI)\d{7}[A-Z0-9]{12}$/)
          .refine(isIBANValid, "Invalid IBAN checksum"),
      ),
    }),
    debtor: swissQrAddressSchema,
    reference: compact.pipe(z.string().max(27)).optional(),
  })
  .superRefine(({ creditor, reference }, ctx) => {
    const valid = isQRIBAN(creditor.account)
      ? !!reference && reference !== "0".repeat(27) && isQRReferenceValid(reference)
      : !reference || isSCORReferenceValid(reference);
    if (!valid)
      ctx.addIssue({
        code: "custom",
        path: ["reference"],
        message: "Invalid reference or incompatible IBAN/reference type",
      });
  });
export type SwissQrPayment = z.output<typeof swissQrPaymentSchema>;

export function validateSwissQrPayment(input: unknown, currency: string, amountMinor: number) {
  z.literal("CHF").parse(currency);
  z.int().positive().max(99_999_999_999).parse(amountMinor);
  return swissQrPaymentSchema.parse(input);
}
