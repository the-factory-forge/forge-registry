import { z } from "zod";

export const interventionParticipantSchema = z
  .object({
    id: z.string().trim().min(1).max(200),
    name: z.string().trim().min(1).max(160),
    email: z.union([z.email().max(254), z.literal("")]),
    external: z.literal(true).optional(),
    lead: z.literal(true).optional(),
    contact: z.literal(true).optional(),
    invitation: z.enum(["none", "cc", "bcc"]).optional(),
    customerId: z.string().trim().min(1).max(200).optional(),
    phone: z
      .string()
      .trim()
      .max(40)
      .refine((v) => !v || (/^\+?[\d ().-]+$/.test(v) && /\d/.test(v)))
      .optional(),
  })
  .strict()
  .refine((p) => !p.external || !p.lead, {
    path: ["lead"],
    error: "Guests cannot lead an intervention.",
  })
  .refine((p) => !p.customerId || p.external, { path: ["customerId"] })
  .refine((p) => !p.external || !!p.email || (p.invitation === "none" && !!p.phone), {
    path: ["email"],
    message: "A guest needs an email address.",
  });

export const interventionDraftSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    location: z.string().trim().max(500),
    siteContact: z
      .strictObject({
        name: z.string().trim().min(1).max(160),
        phone: z
          .string()
          .trim()
          .max(40)
          .refine((value) => !value || (/^\+?[\d ().-]+$/.test(value) && /\d/.test(value)))
          .optional(),
        email: z.union([z.email().max(254), z.literal("")]).optional(),
      })
      .nullish(),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    participants: z.array(interventionParticipantSchema).max(100),
    notes: z.string().max(20000),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (Date.parse(value.endsAt) <= Date.parse(value.startsAt))
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "The end must follow the start." });
    if (value.participants.filter((p) => p.lead).length > 1)
      ctx.addIssue({
        code: "custom",
        path: ["participants"],
        message: "Only one employee can lead an intervention.",
      });
    const addresses = new Set(
      value.participants.filter((p) => !p.external && p.email).map((p) => p.email.toLowerCase()),
    );
    value.participants.forEach((person, index) => {
      if (!person.external || !person.email) return;
      const address = person.email.toLowerCase();
      if (addresses.has(address))
        ctx.addIssue({
          code: "custom",
          path: ["participants", index, "email"],
          message: "intervention_recipient_duplicate",
        });
      addresses.add(address);
    });
    if (new Set(value.participants.map((person) => person.id)).size !== value.participants.length)
      ctx.addIssue({
        code: "custom",
        path: ["participants"],
        message: "A participant can appear only once.",
      });
  });

export type InterventionDraft = z.infer<typeof interventionDraftSchema>;
export type Intervention = InterventionDraft & { id: string; revision: number };

/** Use inside the host's authorized, locked transaction; this helper is not an access check. */
export function reviseIntervention(
  current: Intervention,
  draft: unknown,
  expectedRevision: number,
): Intervention {
  if (current.revision !== expectedRevision) throw new Error("intervention_conflict");
  return {
    siteContact: current.siteContact,
    ...interventionDraftSchema.parse(draft),
    id: current.id,
    revision: current.revision + 1,
  };
}

/** Only the saved notes and an optional trusted host link are shared with participants. */
export function interventionInvitation(
  intervention: Intervention,
  interventionUrl?: string,
  allowEmpty = false,
) {
  const url = z
    .string()
    .max(2048)
    .refine((value) => {
      if (
        !/^https?:\/\//i.test(value) ||
        Array.from(value).some((c) => c.charCodeAt(0) <= 32 || c.charCodeAt(0) === 127)
      )
        return false;
      try {
        const parsed = new URL(value);
        return !parsed.username && !parsed.password;
      } catch {
        return false;
      }
    })
    .optional()
    .parse(interventionUrl);
  const {
    title,
    location,
    startsAt,
    endsAt,
    participants: all,
    notes,
  } = interventionDraftSchema.parse({
    title: intervention.title,
    location: intervention.location,
    startsAt: intervention.startsAt,
    endsAt: intervention.endsAt,
    participants: intervention.participants,
    notes: intervention.notes,
  });
  const hidden = new Set(
    all.filter((p) => p.invitation === "bcc").map((p) => p.email.toLowerCase()),
  );
  if (all.some((p) => !p.invitation && hidden.has(p.email.toLowerCase())))
    throw new Error("intervention_recipient_duplicate");
  const participants = all.filter((p) => !p.invitation);
  if ((!participants.length && !allowEmpty) || participants.some((person) => !person.email))
    throw new Error("intervention_recipient_missing");
  const emails = participants.map((person) => person.email.toLowerCase());
  if (new Set(emails).size !== emails.length) throw new Error("intervention_recipient_duplicate");
  return {
    uid: `intervention-${intervention.id}`,
    sequence: intervention.revision,
    title,
    location,
    startsAt,
    endsAt,
    description: notes,
    url,
    recipients: participants.map(({ name, email }) => ({ name, email })),
  };
}

/** Keep private delivery choices outside the calendar and public review snapshot. */
export function interventionMailing(
  saved: Intervention,
  organizer: { name: string; email: string },
  url?: string,
  allowEmpty = false,
) {
  const copies = saved.participants.flatMap(({ email, invitation }) =>
    invitation === "cc" || invitation === "bcc" ? [{ email, invitation }] : [],
  );
  const hidden = copies.filter((p) => p.invitation === "bcc");
  const { recipients, sequence, ...snapshot } = interventionInvitation(
    saved,
    hidden.length ? undefined : url,
    allowEmpty || copies.length > 0,
  );
  const used = new Set([
    organizer.email.toLowerCase(),
    ...recipients.map((p) => p.email.toLowerCase()),
  ]);
  for (const { email } of copies) {
    if (!email) throw new Error("intervention_recipient_missing");
    if (used.has(email.toLowerCase())) throw new Error("intervention_recipient_duplicate");
    used.add(email.toLowerCase());
  }
  const event = {
    ...snapshot,
    organizer: { name: organizer.name, email: organizer.email },
    participants: recipients,
  };
  const shared = JSON.stringify(event).toLowerCase();
  if (hidden.some((p) => shared.includes(p.email.toLowerCase())))
    throw new Error("intervention_private_address");
  return { event, sequence, copies };
}

export type SentInvitation = Pick<
  Intervention,
  "title" | "startsAt" | "endsAt" | "location" | "notes"
> & {
  participants: readonly { name: string; email: string; invitation?: "none" | "cc" | "bcc" }[];
  responsibleName?: string;
};

export function invitationChanges(
  saved: SentInvitation,
  previous?: SentInvitation,
  includeCopies = false,
) {
  const copyList = (v: SentInvitation) =>
    v.participants
      .filter((p) => p.invitation === "cc" || p.invitation === "bcc")
      .map((p) => p.invitation + ":" + p.email.toLowerCase())
      .sort();
  const copies = includeCopies ? copyList(saved) : [];
  const copiesChanged =
    includeCopies && previous && JSON.stringify(copies) !== JSON.stringify(copyList(previous));
  saved = { ...saved, participants: saved.participants.filter((p) => !p.invitation) };
  if (previous)
    previous = { ...previous, participants: previous.participants.filter((p) => !p.invitation) };
  if (!previous || (!previous.participants.length && !saved.participants.length && !copies.length))
    return { changed: false, removed: [] };
  const addresses = new Set(saved.participants.map((p) => p.email.toLowerCase()));
  const removed = previous.participants.filter((p) => !addresses.has(p.email.toLowerCase()));
  const publicFields = (v: SentInvitation) =>
    JSON.stringify([
      v.title,
      Date.parse(v.startsAt),
      Date.parse(v.endsAt),
      v.location,
      v.notes || "",
      v.responsibleName || "",
      v.participants
        .map((p) => [p.email.toLowerCase(), p.name])
        .sort(([a], [b]) => a.localeCompare(b)),
    ]);
  return { changed: !!copiesChanged || publicFields(saved) !== publicFields(previous), removed };
}
