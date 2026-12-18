import {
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
