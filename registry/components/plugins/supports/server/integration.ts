import type {
  SupportActivity,
  SupportAuthor,
  SupportPriority,
  SupportTicket,
} from "@/components/plugins/supports/types";
import type { DatabaseTransaction } from "@/components/utils/database";

export type SupportMutation =
  | { kind: "create"; ticketId: string }
  | { kind: "priority"; ticketId: string; priority: SupportPriority | null }
  | { kind: "comment" | "status"; ticketId: string; activityId: string };

/** Trusted server composition only; never expose this port through browser transport. */
export interface SupportsIntegration<Context> {
  authorize(context: Context, permission: "read", ticketId?: string): Promise<SupportAuthor>;
  authorize(context: Context, permission: "comment", ticketId: string): Promise<SupportAuthor>;
  readAttachment(
    ticketId: string,
    attachmentId: string,
  ): Promise<{ contentType: string; bytes: Uint8Array }>;
  snapshot(
    tx: DatabaseTransaction,
    ticketId: string,
  ): Promise<{ ticket: SupportTicket; activity: SupportActivity[] }>;
  lock(tx: DatabaseTransaction, ticketId: string): Promise<void>;
  apply(
    tx: DatabaseTransaction,
    ticketId: string,
    input: Omit<SupportActivity, "attachments">,
  ): Promise<void>;
}
