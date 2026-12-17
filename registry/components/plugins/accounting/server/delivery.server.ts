import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import { z } from "zod";

import type { DeliveryAttempt } from "@/components/plugins/accounting/server/schema";
import type { DatabaseTransaction, PluginDatabase } from "@/components/utils/database";

/** Only signal rejection when this attempt definitely did not send. */
export class DeliveryRejected extends Error {}

type Snapshot = {
  number: number;
  version: number;
  issued: { token: string } | null;
  sentAt: string | null;
  deliveryAttempt: DeliveryAttempt | null;
};

export function accountingDelivery<
  Row extends Snapshot,
  Doc extends { recipient: { email?: string | null } },
>({
  db,
  read,
  prepare,
  render,
  sendEmail,
  save,
}: {
  db: PluginDatabase;
  read: (tx: DatabaseTransaction, id: string, action: "read" | "send") => Promise<Row>;
  prepare: (tx: DatabaseTransaction, row: Row) => Promise<Doc>;
  render: (document: Doc) => Promise<Uint8Array>;
  sendEmail?: (document: Doc, pdf: Uint8Array) => Promise<void>;
  save: (
    tx: DatabaseTransaction,
    id: string,
    patch: {
      deliveryAttempt: DeliveryAttempt | null;
      sentAt?: string;
      sentTo?: string;
      version?: number;
    },
  ) => Promise<Row>;
}) {
  async function pdf(doc: Doc) {
    const bytes = Buffer.from(await render(doc));
    if (!bytes.length) throw new Error("EMPTY_PDF");
    return bytes;
  }
  async function reviewed(tx: DatabaseTransaction, id: string, token: string) {
    const row = await read(tx, id, "send");
    if (!row.issued || row.issued.token !== token) throw new Error("CONFLICT");
    return row;
  }
  async function finish(
    id: string,
    token: string,
    attemptId: string,
    accepted: boolean,
    manual: boolean,
  ) {
    return db.transaction(async (tx) => {
      const row = await reviewed(tx, id, token);
      const attempt = row.deliveryAttempt;
      if (!attempt || attempt.id !== attemptId) throw new Error("CONFLICT");
      if (manual && Date.now() < Date.parse(attempt.reviewAfter))
        throw new Error("DELIVERY_PENDING");
      return save(tx, id, {
        deliveryAttempt: null,
        // Rejecting the attempt invalidates any rendering that started before it.
        ...(accepted
          ? { sentAt: new Date().toISOString(), sentTo: attempt.recipient }
          : { version: row.version + 1 }),
      });
    });
  }
  async function deliver(id: string, token: string) {
    const snapshot = await db.transaction(async (tx) => {
      const row = await reviewed(tx, id, token);
      if (row.sentAt) return { row };
      if (row.deliveryAttempt) throw new Error("DELIVERY_PENDING");
      return { row, doc: await prepare(tx, row) };
    });
    if (!snapshot.doc) return snapshot.row;
    if (!sendEmail) throw new Error("MAIL_UNAVAILABLE");
    const recipient = z.email().parse(snapshot.doc.recipient.email);
    const bytes = await pdf(snapshot.doc);
    const reserved = await db.transaction(async (tx) => {
      const row = await reviewed(tx, id, token);
      if (row.sentAt) return row;
      if (row.deliveryAttempt) throw new Error("DELIVERY_PENDING");
      if (
        row.version !== snapshot.row.version ||
        !isDeepStrictEqual(snapshot.doc, await prepare(tx, row))
      )
        throw new Error("CONFLICT");
      return save(tx, id, {
        deliveryAttempt: {
          id: randomUUID(),
          recipient,
          startedAt: new Date().toISOString(),
          // Allow two ten-second requests plus time to persist the receipt.
          reviewAfter: new Date(Date.now() + 30_000).toISOString(),
        },
      });
    });
    if (!reserved.deliveryAttempt) return reserved;
    // A timeout or a crash after acceptance leaves the reservation for manual verification.
    try {
      await sendEmail(snapshot.doc, bytes);
    } catch (error) {
      if (error instanceof DeliveryRejected) {
        await finish(id, token, reserved.deliveryAttempt.id, false, false);
      }
      throw error;
    }
    return finish(id, token, reserved.deliveryAttempt.id, true, false);
  }
  // Collapse double clicks on one client. Other clients are serialized by the persisted reservation.
  const inFlight = new Map<string, Promise<Row>>();
  return {
    async document(id: string) {
      const { number, doc } = await db.transaction(async (tx) => {
        const row = await read(tx, id, "read");
        return { number: row.number, doc: await prepare(tx, row) };
      });
      const bytes = await pdf(doc);
      await db.transaction(async (tx) => {
        const current = await read(tx, id, "read");
        if (!isDeepStrictEqual(doc, await prepare(tx, current))) throw new Error("CONFLICT");
      });
      return { number, bytes };
    },
    send(id: string, token: string) {
      const key = JSON.stringify([id, token]);
      const pending = inFlight.get(key);
      if (pending) return pending;
      const result = deliver(id, token).finally(() => inFlight.delete(key));
      inFlight.set(key, result);
      return result;
    },
    resolveDelivery(id: string, token: string, attemptId: string, accepted: boolean) {
      return finish(id, token, attemptId, z.boolean().parse(accepted), true);
    },
  };
}
