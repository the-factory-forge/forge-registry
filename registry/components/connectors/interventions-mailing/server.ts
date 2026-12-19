import { z } from "zod";

import {
  interventionCalendar,
  interventionDeliverySchema,
  personalInterventionCalendar,
  interventionCalendarSchema,
  type CalendarMethod,
} from "@/components/connectors/interventions-mailing/calendar";
import { renderEmail, type MailingBrand } from "@/components/plugins/mailing";
import type { OutgoingEmail } from "@/components/plugins/mailing/resend.server";

/** Host-owned, persisted delivery: preserve its ID, recipients and ICS bytes on retry. */
export async function renderInterventionEmail(options: {
  event: unknown;
  method: CalendarMethod;
  calendarContent: string;
  notificationId: string;
  recipient: string;
  brand: MailingBrand;
  legacyHtml?: boolean;
  visibleCopies?: readonly string[];
  locale?: string;
  timeZone?: string;
  copy?: {
    subject: string;
    message: string;
    date: string;
    location: string;
    organizer: string;
    open: string;
  };
}): Promise<OutgoingEmail> {
  const event = interventionCalendarSchema.parse(options.event);
  if (
    !options.notificationId ||
    !event.participants.some((p) => p.email.toLowerCase() === options.recipient.toLowerCase())
  )
    throw new Error("intervention_delivery_invalid");
  if (
    !["REQUEST", "CANCEL"].includes(options.method) ||
    !options.calendarContent.includes(`\r\nMETHOD:${options.method}\r\n`)
  )
    throw new Error("intervention_calendar_method_mismatch");
  const copy = options.copy ?? {
    subject: `${options.method === "CANCEL" ? "Invitation cancelled" : "Invitation"} · ${event.title}`,
    message:
      options.method === "CANCEL"
        ? "Your invitation has been cancelled."
        : "Please respond from your calendar.",
    date: "Date",
    location: "Location",
    organizer: "Organizer",
    open: "View intervention",
  };
  const date = (value: string) =>
    new Date(value).toLocaleString(options.locale ?? "en", { timeZone: options.timeZone ?? "UTC" });
  const when = new Intl.DateTimeFormat(options.locale ?? "en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: options.timeZone ?? "UTC",
  });
  const cc = z
    .array(z.email())
    .parse(options.visibleCopies ?? [])
    .join(", ");
  const body = !options.legacyHtml
    ? {
        text: [
          copy.subject,
          copy.message,
          copy.date +
            " · " +
            when.formatRange(new Date(event.startsAt), new Date(event.endsAt)) +
            " (" +
            (options.timeZone ?? "UTC") +
            ")",
          event.location && copy.location + " · " + event.location,
          copy.organizer + " · " + event.organizer.name + " <" + event.organizer.email + ">",
          cc && "CC: " + cc,
          event.description,
          event.url,
        ]
          .filter(Boolean)
          .join("\n"),
      }
    : await renderEmail({
        brand: options.brand,
        locale: options.locale ?? "en",
        heading: copy.subject,
        preview: copy.message,
        paragraphs: [copy.message],
        details: [
          { label: copy.date, value: `${date(event.startsAt)} – ${date(event.endsAt)}` },
          { label: copy.location, value: event.location },
          { label: copy.organizer, value: `${event.organizer.name} <${event.organizer.email}>` },
          ...(cc ? [{ label: "CC", value: cc }] : []),
          ...(event.description ? [{ label: event.title, value: event.description }] : []),
        ],
        action: event.url ? { label: copy.open, url: event.url } : undefined,
      });
  return {
    id: options.notificationId,
    to: options.recipient,
    replyTo: event.organizer.email,
    subject: copy.subject,
    ...body,
    attachments: [
      {
        filename: "intervention.ics",
        content: new TextEncoder().encode(options.calendarContent),
        contentType: `text/calendar; charset=utf-8; method=${options.method}`,
      },
    ],
  };
}

type DeliveryOptions = Pick<
  Parameters<typeof renderInterventionEmail>[0],
  "brand" | "locale" | "timeZone" | "method" | "event" | "copy" | "legacyHtml"
> & {
  sequence: number;
  stamp: Date;
  /** Unique, opaque outbox batch ID. Freeze the resulting messages before sending. */
  batchId: string;
  copies: readonly { email: string; invitation: "cc" | "bcc" }[];
  /** Host stores the private file under an expiring, unguessable HTTPS link. */
  saveCalendar?: (file: { id: string; content: string }) => Promise<string>;
  copyLabels?: {
    subject: string;
    message: string;
    add: string;
    date: string;
    location: string;
    organizer: string;
  };
};

const addresses = z
  .array(z.object({ email: z.email().max(254), invitation: z.enum(["cc", "bcc"]) }))
  .max(100);

/** Render one outbox item per address, never a shared CC/BCC transport envelope. */
export async function renderInterventionDeliveries(
  options: DeliveryOptions,
): Promise<OutgoingEmail[]> {
  const event = interventionDeliverySchema.parse(options.event);
  const copies = addresses.parse(options.copies);
  const batch = z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,180}$/)
    .parse(options.batchId);
  const organizer = event.organizer.email.toLowerCase();
  const recipients = event.participants.filter((p) => p.email.toLowerCase() !== organizer);
  const used = new Set([organizer, ...recipients.map((p) => p.email.toLowerCase())]);
  if (event.calendarOrganizerEmail) used.add(event.calendarOrganizerEmail.toLowerCase());
  for (const { email } of copies) {
    if (used.has(email.toLowerCase())) throw new Error("intervention_recipient_duplicate");
    used.add(email.toLowerCase());
  }
  if (!recipients.length && !copies.length) throw new Error("intervention_recipient_missing");
  const hidden = copies.filter((p) => p.invitation === "bcc").map((p) => p.email.toLowerCase());
  const visible = copies.filter((p) => p.invitation === "cc").map((p) => p.email);
  // Never include a route to the participant table when blind copies exist.
  if (hidden.length) event.url = undefined;
  function checkPublic(value: unknown) {
    const text = JSON.stringify(value).toLowerCase();
    if (hidden.some((email) => text.includes(email)))
      throw new Error("intervention_private_address");
  }
  checkPublic([event, options.brand, options.copy, options.copyLabels]);
  z.enum(["REQUEST", "CANCEL"]).parse(options.method);
  const cancel = options.method === "CANCEL";
  const calendar = recipients.length
    ? interventionCalendar(event, options.sequence, options.method, options.stamp)
    : undefined;
  const personal =
    copies.length && !cancel
      ? personalInterventionCalendar(event, options.sequence, options.stamp)
      : undefined;
  if (personal && !options.saveCalendar) throw new Error("intervention_calendar_storage_required");
  const messages: OutgoingEmail[] = [];
  if (calendar)
    for (const [index, person] of recipients.entries()) {
      const mail = await renderInterventionEmail({
        ...options,
        event,
        recipient: person.email,
        visibleCopies: visible,
        calendarContent: calendar,
        notificationId: batch + "-to-" + index,
      });
      messages.push(mail);
    }
  const labels = options.copyLabels ?? {
    subject: (cancel ? "Cancelled" : "For information") + " · " + event.title,
    message: cancel
      ? "This visit was cancelled. Remove any personal calendar entry manually."
      : "No response is needed. Calendar imports do not update automatically.",
    add: "Add to my calendar",
    date: "Date",
    location: "Location",
    organizer: "Organizer",
  };
  const zone = options.timeZone ?? "UTC";
  const range = new Intl.DateTimeFormat(options.locale ?? "en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: zone,
  }).formatRange(new Date(event.startsAt), new Date(event.endsAt));
  const links = new Set<string>();
  for (const [index, person] of copies.entries()) {
    const id = batch + "-copy-" + index;
    let action;
    if (personal && options.saveCalendar) {
      const url = await options.saveCalendar({ id, content: personal });
      const parsed = new URL(url);
      if (
        parsed.protocol !== "https:" ||
        parsed.username ||
        parsed.password ||
        links.has(parsed.href)
      )
        throw new Error("intervention_calendar_link_invalid");
      checkPublic(decodeURIComponent(url));
      links.add(parsed.href);
      action = { url, label: labels.add };
    }
    const body = await renderEmail({
      brand: options.brand,
      locale: options.locale ?? "en",
      heading: labels.subject,
      preview: labels.message,
      paragraphs: [labels.message, ...(event.description ? [event.description] : [])],
      details: [
        { label: labels.date, value: range + " (" + zone + ")" },
        ...(event.location ? [{ label: labels.location, value: event.location }] : []),
        {
          label: labels.organizer,
          value: event.organizer.name + " <" + event.organizer.email + ">",
        },
        ...(visible.length ? [{ label: "CC", value: visible.join(", ") }] : []),
      ],
      action,
    });
    messages.push({
      id,
      to: person.email,
      replyTo: event.organizer.email,
      subject: labels.subject,
      ...body,
    });
  }
  return messages;
}

/** Serve only after the host has checked the opaque token, expiry and revocation. */
export function interventionCalendarDownload(content: string) {
  return new Response(content, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="intervention.ics"',
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
