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
export const offerInputSchema = documentFields
  .extend({ validUntil: z.iso.date() })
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
      recipient: recipientSnapshot(customer),
      content,
    },
  };
}
export interface OfferRow {
  id: string;
  number: number;
  customerId: string;
  customer: string;
  title: string;
  date: string;
  validUntil: string;
  currency: string;
  net: number;
  gross: number;
  status: OfferStatus;
  sent: boolean;
}
export function offerRow(offer: Offer, customer: OfferRecipient): OfferRow {
  const content = displayedContent(offer);
  const recipient = offer.issued?.recipient ?? customer;
  const { net, gross } = documentTotals(
    content.lines,
    offer.currency,
    content.pricing ?? (!offer.issued || !!offer.issued.roundFinal),
  );
  return {
    id: offer.id,
    number: offer.number,
    customerId: offer.customerId,
    customer: recipient.companyName || recipient.name,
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
