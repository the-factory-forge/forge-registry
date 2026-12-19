import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

export interface NotificationPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export function createNotificationSchema(user: { id: AnySQLiteColumn<{ data: string }> }) {
  const devices = sqliteTable(
    "notification_device",
    {
      id: text("id").primaryKey(),
      userId: text("user_id")
        .notNull()
        .references(() => user.id, { onDelete: "cascade" }),
      endpoint: text("endpoint").notNull().unique(),
      keys: text("keys", { mode: "json" }).$type<{ auth: string; p256dh: string }>().notNull(),
      locale: text("locale").notNull(),
      registeredAt: integer("registered_at", { mode: "timestamp_ms" }).notNull(),
    },
    (t) => [index("notification_device_user").on(t.userId)],
  );
  const deliveries = sqliteTable(
    "notification_delivery",
    {
      id: text("id").primaryKey(),
      deviceId: text("device_id")
        .notNull()
        .references(() => devices.id, { onDelete: "cascade" }),
      eventId: text("event_id").notNull(),
      payload: text("payload", { mode: "json" }).$type<NotificationPayload>().notNull(),
      dueAt: integer("due_at", { mode: "timestamp_ms" }).notNull(),
      attempts: integer("attempts").notNull().default(0),
    },
    (t) => [
      uniqueIndex("notification_event_device").on(t.eventId, t.deviceId),
      index("notification_due").on(t.dueAt),
    ],
  );
  return { devices, deliveries };
}
export type NotificationSchema = ReturnType<typeof createNotificationSchema>;
