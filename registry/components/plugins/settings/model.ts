import { z } from "zod";
const field = z.string().trim().min(1).max(120);
export const companySchema = z
  .object({
    name: field,
    street: field,
    number: z.string().trim().max(16),
    zip: field.max(16),
    city: field,
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/),
    phone: field.regex(/^[+0-9 ()-]+$/),
    email: z.email().max(254),
  })
  .strict();
export type Company = z.output<typeof companySchema>;
export function addressLines(company: Company) {
  return [
    [company.street, company.number].filter(Boolean).join(" "),
    company.zip + " " + company.city,
    company.country,
  ];
}
export function publicContact(company: Company) {
  const { name, phone, email } = company;
  const address = addressLines(company).join(", ");
  const query = encodeURIComponent(address);
  return {
    name,
    phone,
    email,
    address,
    mapsUrl: "https://maps.google.com/?q=" + query,
    mapsEmbed: "https://maps.google.com/maps?q=" + query + "&output=embed",
  };
}
