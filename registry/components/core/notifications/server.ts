import { randomUUID } from "node:crypto";

import { and, asc, eq, lte } from "drizzle-orm";

import type { DatabaseTransaction, PluginDatabase } from "@/components/utils/database";

import type { NotificationPayload, NotificationSchema } from "./schema";

type Device = NotificationSchema["devices"]["$inferSelect"];
type Subscription = Pick<Device, "endpoint" | "keys">;

export function createNotifications(
  db: PluginDatabase,
  { devices, deliveries }: NotificationSchema,
) {
  const owned = (userId: string, endpoint: string) =>
    and(eq(devices.endpoint, endpoint), eq(devices.userId, userId));
  return {
    async isRegistered(userId: string, endpoint: string) {
      const [row] = await db
        .select({ id: devices.id })
        .from(devices)
        .where(owned(userId, endpoint));
      return Boolean(row);
    },
    async subscribe(userId: string, locale: string, subscription: Subscription) {
      await db.transaction(async (tx) => {
        // A browser may change accounts. Never transfer a pending delivery to the new owner.
        await tx.delete(devices).where(eq(devices.endpoint, subscription.endpoint));
        const existing = await tx
          .select({ id: devices.id })
          .from(devices)
          .where(eq(devices.userId, userId))
          .limit(10);
        if (existing.length >= 10) throw new Error("Too many registered devices");
        await tx.insert(devices).values({
          id: randomUUID(),
          userId,
          locale,
          endpoint: subscription.endpoint,
          keys: subscription.keys,
          registeredAt: new Date(),
        });
      });
    },
    async unsubscribe(userId: string, endpoint: string) {
      await db.delete(devices).where(owned(userId, endpoint));
    },
    async enqueue(
      this: void,
      tx: DatabaseTransaction,
      userId: string,
      eventId: string,
      occurredAt: Date,
      render: (locale: string) => NotificationPayload,
    ) {
      const targets = await tx
        .select({ id: devices.id, locale: devices.locale })
        .from(devices)
        .where(and(eq(devices.userId, userId), lte(devices.registeredAt, occurredAt)));
      if (!targets.length) return;
      await tx
        .insert(deliveries)
        .values(
          targets.map((device) => ({
            id: randomUUID(),
            deviceId: device.id,
            eventId,
            payload: render(device.locale),
            dueAt: new Date(),
          })),
        )
        .onConflictDoNothing();
    },
    async process(
      canReceive: (userId: string) => Promise<boolean>,
      send: (
        subscription: Subscription,
        payload: NotificationPayload,
      ) => Promise<"sent" | "retry" | "expired" | "failed">,
    ) {
      const counts = { sent: 0, expired: 0, retry: 0, failed: 0 };
      const due = await db
        .select({ id: deliveries.id, attempts: deliveries.attempts })
        .from(deliveries)
        .where(lte(deliveries.dueAt, new Date()))
        .orderBy(asc(deliveries.dueAt))
        .limit(20);
      for (const job of due) {
        // A short claim survives overlapping ticks and expires after an interrupted send.
        const attempts = job.attempts + 1;
        const [claim] = await db
          .update(deliveries)
          .set({ attempts, dueAt: new Date(Date.now() + 120_000) })
          .where(
            and(
              eq(deliveries.id, job.id),
              eq(deliveries.attempts, job.attempts),
              lte(deliveries.dueAt, new Date()),
            ),
          )
          .returning();
        if (!claim) continue;
        const [device] = await db.select().from(devices).where(eq(devices.id, claim.deviceId));
        if (!device) continue;
        const result = (await canReceive(device.userId))
          ? await send({ endpoint: device.endpoint, keys: device.keys }, claim.payload)
          : "expired";
        const current = and(eq(deliveries.id, claim.id), eq(deliveries.attempts, attempts));
        if (result === "expired") {
          await db.delete(devices).where(eq(devices.id, device.id));
        } else if (result === "retry" && attempts < 5) {
          await db
            .update(deliveries)
            .set({ dueAt: new Date(Date.now() + 60_000 * 2 ** (attempts - 1)) })
            .where(current);
        } else {
          await db.delete(deliveries).where(current);
        }
        counts[result === "retry" && attempts >= 5 ? "failed" : result]++;
      }
      return counts;
    },
  };
}
