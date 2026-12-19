import { z } from "zod";

const person = z
  .object({ name: z.string().trim().min(1).max(200), email: z.email().max(254) })
  .strict();
export const interventionDeliverySchema = z
  .object({
    uid: z
      .string()
      .min(1)
      .max(500)
      .refine(
        (value) => !Array.from(value).some((c) => c.charCodeAt(0) <= 32 || c.charCodeAt(0) === 127),
      ),
    title: z.string().trim().min(1).max(200),
    location: z.string().max(2000),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    organizer: person,
    calendarOrganizerEmail: z.email().optional(),
    participants: z.array(person).max(100),
    url: z
      .string()
      .max(2048)
      .refine((value) => {
        if (
          !/^https?:\/\//i.test(value) ||
          Array.from(value).some((c) => c.charCodeAt(0) <= 32 || c.charCodeAt(0) === 127)
        )
          return false;
        let url: URL;
        try {
          url = new URL(value);
        } catch {
          return false;
        }
        return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
      })
      .optional(),
    /** Reviewed saved notes or other participant-facing copy supplied by the host. */
    description: z.string().max(20000).default(""),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      Math.floor(Date.parse(value.endsAt) / 1000) <= Math.floor(Date.parse(value.startsAt) / 1000)
    )
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "The end must follow the start." });
    if (
      new Set(value.participants.map((p) => p.email.toLowerCase())).size !==
      value.participants.length
    )
      ctx.addIssue({
        code: "custom",
        path: ["participants"],
        message: "Each participant needs a unique email.",
      });
  });
export const interventionCalendarSchema = interventionDeliverySchema.refine(
  (event) => event.participants.length > 0,
  { path: ["participants"], message: "Missing participants." },
);
export type InterventionCalendar = z.output<typeof interventionCalendarSchema>;
export type CalendarMethod = "REQUEST" | "CANCEL";
const envelopeSchema = z.object({
  sequence: z.number().int().min(0).max(2147483647),
  method: z.enum(["REQUEST", "CANCEL"]),
  stamp: z.date().refine((date) => date.getUTCFullYear() >= 0 && date.getUTCFullYear() <= 9999),
});
const encoder = new TextEncoder();
const utc = (value: string | Date) =>
  new Date(value).toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
function text(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}
function parameter(value: string) {
  return value
    .replace(/\^/g, "^^")
    .replace(/\r\n|\r|\n/g, "^n")
    .replace(/"/g, "^'");
}
/** RFC 5545: the continuation space counts toward the 75 UTF-8 octets. */
function fold(line: string) {
  let output = "",
    octets = 0;
  for (const character of line) {
    const size = encoder.encode(character).byteLength;
    if (octets + size > 75) {
      output += "\r\n ";
      octets = 1;
    }
    output += character;
    octets += size;
  }
  return output;
}
/** Build once when the host saves its outbox snapshot; retries reuse those bytes. */
export function interventionCalendar(
  input: unknown,
  sequence: number,
  method: CalendarMethod,
  stamp: Date,
  scope: "event" | "attendees" | "copy" = "event",
) {
  const event = interventionCalendarSchema.parse(input);
  envelopeSchema.parse({ sequence, method, stamp });
  if (scope !== "event" && scope !== (method === "REQUEST" ? "copy" : "attendees"))
    throw new Error("intervention_calendar_scope_invalid");
  const copy = scope === "copy";
  const organizer = event.calendarOrganizerEmail ?? event.organizer.email;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Forge//Interventions//EN",
    "CALSCALE:GREGORIAN",
    ...(copy ? [] : [`METHOD:${method}`]),
    "BEGIN:VEVENT",
    `UID:${text(event.uid)}`,
    `SEQUENCE:${sequence}`,
    `DTSTAMP:${utc(stamp)}`,
    `DTSTART:${utc(event.startsAt)}`,
    `DTEND:${utc(event.endsAt)}`,
    `SUMMARY:${text(event.title)}`,
    `LOCATION:${text(event.location)}`,
    ...(copy ? [] : [`ORGANIZER;CN="${parameter(event.organizer.name)}":mailto:${organizer}`]),
    ...(copy
      ? []
      : event.participants.filter((p) => p.email.toLowerCase() !== organizer.toLowerCase())
    ).map(
      (p) =>
        `ATTENDEE;CN="${parameter(p.name)}";ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION${method === "REQUEST" ? ";RSVP=TRUE" : ""}:mailto:${p.email}`,
    ),
    ...(event.url ? [`URL:${event.url}`] : []),
    `DESCRIPTION:${text([event.description, event.url].filter(Boolean).join("\n"))}`,
    // RFC 5546 section 3.2.5 omits STATUS when only particular attendees are removed.
    ...(scope === "attendees" ? [] : [`STATUS:${method === "CANCEL" ? "CANCELLED" : "CONFIRMED"}`]),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Legacy technical organizer policy. New hosts use the human organizer and a personal copy. */
export function calendarSender(
  organizer: string,
  participants: readonly { email: string }[],
  from?: string,
) {
  const includes = (address: string) =>
    participants.some((p) => p.email.toLowerCase() === address.toLowerCase());
  if (!includes(organizer)) return undefined;
  const address = z.email().safeParse((from?.match(/<([^<>]+)>$/)?.[1] ?? from)?.trim());
  if (!address.success || includes(address.data))
    throw new Error("intervention_calendar_sender_required");
  return address.data;
}

/** Import only. Never link to the host's participant list or reuse the RSVP UID. */
export function personalInterventionCalendar(input: unknown, sequence: number, stamp: Date) {
  const event = interventionDeliverySchema.parse(input);
  return interventionCalendar(
    { ...event, uid: "copy-" + event.uid, url: undefined, participants: [event.organizer] },
    sequence,
    "REQUEST",
    stamp,
    "copy",
  );
}
