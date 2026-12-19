import { z } from "zod";

import { documentFields, documentTotals } from "@/components/plugins/accounting/pricing";
import type { Customer } from "@/components/plugins/customers/types";
import { customerDisplayName } from "@/components/plugins/customers/utils";
export * from "@/components/plugins/accounting/pricing";

export const offerStatuses = ["draft", "pending", "accepted", "declined"] as const;
export type OfferStatus = (typeof offerStatuses)[number];
export const offerSortFields = [
  "number",
  "title",
  "date",
  "validUntil",
  "status",
  "net",
  "gross",
] as const;
export const offerDefaultSort = { field: "number", direction: "desc" } as const;
export const addressSchema = z.object({
  name: z.string().trim().min(1).max(200),
  street: z.string().trim().min(1).max(200),
  number: z.string().trim().max(32),
  postal: z.string().trim().max(32),
  city: z.string().trim().min(1).max(200),
  country: z.string().trim().max(100),
  complement: z.string().trim().max(300),
  email: z.union([z.literal(""), z.email().max(254)]),
});
export type OfferAddress = z.output<typeof addressSchema>;
export function offerAddressee(customer: OfferRecipient, address?: OfferAddress): OfferRecipient {
  if (!address) return customer;
  const recipient = {
    id: customer.id,
    name: address.name,
    companyName: null,
    email: address.email,
    street: [address.street, address.number].filter(Boolean).join(" "),
    addressComplement: address.complement,
    city: [[address.postal, address.city].filter(Boolean).join(" "), address.country]
      .filter(Boolean)
      .join(", "),
  };
  // The dialog shows the company and contact in one field. Keep the validated debtor on email edits.
  if (
    recipient.name === customerDisplayName(customer) &&
    recipient.street === customer.street &&
    recipient.addressComplement === (customer.addressComplement ?? "") &&
    recipient.city === customer.city
  )
    return { ...recipientSnapshot(customer), email: address.email };
  return recipient;
}
export const offerInputSchema = documentFields
  .extend({ address: addressSchema.optional(), validUntil: z.iso.date() })
  .refine((value) => value.validUntil >= value.date, {
    path: ["validUntil"],
    message: "Invalid validity date",
  });

export type OfferInput = z.output<typeof offerInputSchema>;
export type OfferRecipient = Pick<
  Customer,
  "id" | "name" | "companyName" | "email" | "street" | "addressComplement" | "city"
>;
export function recipientAddressLines(r: OfferRecipient) {
  return [customerDisplayName(r), r.street, r.addressComplement, r.city].filter(
    (line): line is string => !!line,
  );
}
export function recipientSnapshot(customer: OfferRecipient): OfferRecipient {
  const { id, name, companyName, email, street, addressComplement, city } = customer;
  return { id, name, companyName, email, street, addressComplement, city };
}
export function emptyOffer(date: string): OfferInput {
  return { title: "", date, validUntil: date, terms: "", notes: "", lines: [] };
}
export function formatOfferNumber(number: number) {
  return `#of-${number}`;
}

export interface OfferSender {
  issuer: string;
  issuerAddress?: string;
}
export interface IssuedOffer extends OfferSender {
  /** Absent on offers issued before final-total rounding. */
  roundFinal?: true;
  token: string;
  number: number;
  currency: string;
  locale: string;
  issuedAt: string;
  recipient: OfferRecipient;
  content: OfferInput;
}
export interface Offer {
  id: string;
  number: number;
  customerId: string;
  currency: string;
  version: number;
  status: OfferStatus;
  draft: OfferInput | null;
  issued: IssuedOffer | null;
  sentAt: string | null;
}
export function displayedContent(offer: Offer) {
  return offer.issued?.content ?? offer.draft!;
}
export function issueOffer(
  offer: Offer,
  customer: OfferRecipient,
  metadata: Pick<IssuedOffer, "locale" | "issuer" | "issuerAddress" | "issuedAt" | "token">,
): Offer {
  if (!offer.draft || !offer.draft.lines.length || customer.id !== offer.customerId)
    throw new Error("INVALID");
  const content = offerInputSchema.parse(offer.draft);
  return {
    ...offer,
    status: "pending",
    sentAt: null,
    draft: null,
    version: offer.version + 1,
    issued: {
      ...metadata,
      roundFinal: true,
      number: offer.number,
      currency: offer.currency,
      recipient: recipientSnapshot(offerAddressee(customer, content.address)),
      content,
    },
  };
}
export interface OfferRow {
  id: string;
  number: number;
  customerId: string;
  customer: string;
  recipientName?: string;
  title: string;
  date: string;
  validUntil: string;
  currency: string;
  net: number;
  gross: number;
  status: OfferStatus;
  sent: boolean;
}
/** Only the account owner's name may label the link to customerId. */
export function directoryCustomer(customer: string, issuedName?: string | null) {
  return {
    customer,
    ...(issuedName && issuedName !== customer ? { recipientName: issuedName } : {}),
  };
}
export function offerRow(offer: Offer, customer: OfferRecipient): OfferRow {
  const content = displayedContent(offer);
  const recipient = offer.issued?.recipient;
  const { net, gross } = documentTotals(
    content.lines,
    offer.currency,
    content.pricing ?? (!offer.issued || !!offer.issued.roundFinal),
  );
  return {
    id: offer.id,
    number: offer.number,
    customerId: offer.customerId,
    ...directoryCustomer(
      customer.companyName?.trim() || customer.name,
      recipient?.companyName?.trim() || recipient?.name,
    ),
    title: content.title,
    date: content.date,
    validUntil: content.validUntil,
    currency: offer.currency,
    net,
    gross,
    status: offer.status,
    sent: !!offer.sentAt,
  };
}
