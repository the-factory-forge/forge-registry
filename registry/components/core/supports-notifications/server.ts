import { eq } from "drizzle-orm";

import type { createNotifications } from "@/components/core/notifications/server";
import type {
  SupportsIntegration,
  SupportMutation,
} from "@/components/plugins/supports/server/integration";
import {
  supportsActivity as activity,
  supportsTickets as tickets,
} from "@/components/plugins/supports/server/schema";
import type { DatabaseTransaction } from "@/components/utils/database";

const messages = {
  en: {
    comment: "New reply to your support request",
    closed: "Your support request was resolved",
    open: "Your support request was reopened",
    canceled: "Your support request was canceled",
  },
  fr: {
    comment: "Nouvelle réponse à votre demande",
    closed: "Votre demande a été résolue",
    open: "Votre demande a été rouverte",
    canceled: "Votre demande a été annulée",
  },
  de: {
    comment: "Neue Antwort auf Ihre Anfrage",
    closed: "Ihre Anfrage wurde gelöst",
    open: "Ihre Anfrage wurde wieder geöffnet",
    canceled: "Ihre Anfrage wurde storniert",
  },
  it: {
    comment: "Nuova risposta alla tua richiesta",
    closed: "La tua richiesta è stata risolta",
    open: "La tua richiesta è stata riaperta",
    canceled: "La tua richiesta è stata annullata",
  },
};

export function supportNotifications(options: {
  enqueue: ReturnType<typeof createNotifications>["enqueue"];
  siteName: string;
  ticketPath: (locale: string, id: string) => string;
}) {
  async function onMutation(tx: DatabaseTransaction, event: SupportMutation) {
    if (!("activityId" in event)) return;
    const [row] = await tx
      .select({
        owner: tickets.author,
        actor: activity.author,
        kind: activity.kind,
        status: activity.status,
        createdAt: activity.createdAt,
      })
      .from(activity)
      .innerJoin(tickets, eq(tickets.id, activity.ticketId))
      .where(eq(activity.id, event.activityId));
    if (!row || row.actor.id === row.owner.id) return;
    const kind = row.kind === "comment" ? "comment" : row.status;
    if (!kind) return;
    await options.enqueue(
      tx,
      row.owner.id,
      `supports:${event.activityId}`,
      row.createdAt,
      (locale) => {
        const copy =
          locale === "fr" || locale === "it" || locale === "de" ? messages[locale] : messages.en;
        return {
          title: options.siteName,
          body: copy[kind],
          url: options.ticketPath(locale, event.ticketId),
          tag: `supports:${event.ticketId}`,
        };
      },
    );
  }
  // Remote activity bypasses the local mutation hook to prevent GitHub echoes.
  function withImports<Context>(
    integration: SupportsIntegration<Context>,
  ): SupportsIntegration<Context> {
    return {
      ...integration,
      async apply(tx, ticketId, input) {
        await integration.apply(tx, ticketId, input);
        if (input.author.id.startsWith("github:") && input.author.name.endsWith("[bot]")) return;
        await onMutation(tx, { kind: input.kind, ticketId, activityId: input.id });
      },
    };
  }
  return { onMutation, withImports };
}
