import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";

import type {
  Reservation,
  ReservationResource,
  ReservationService,
  ReservationSettings,
  ReservationMode,
} from "@/components/plugins/reservations/types";

export const reservationSettings = sqliteTable(
  "reservations_settings",
  {
    id: text("id").primaryKey(),
    document: text("document", { mode: "json" })
      .$type<ReservationSettings & { mode?: ReservationMode }>()
      .notNull(),
  },
  (t) => [check("reservations_settings_id_check", sql`${t.id} = 'business'`)],
);
export const reservationResources = sqliteTable("reservations_resource", {
  id: text("id").primaryKey(),
  document: text("document", { mode: "json" }).$type<ReservationResource>().notNull(),
});
export const reservationServices = sqliteTable("reservations_service", {
  id: text("id").primaryKey(),
  document: text("document", { mode: "json" }).$type<ReservationService>().notNull(),
});
export const reservations = sqliteTable(
  "reservations_booking",
  {
    id: text("id").primaryKey(),
    document: text("document", { mode: "json" }).$type<Reservation>().notNull(),
    status: text("status")
      .$type<Reservation["status"]>()
      .generatedAlwaysAs(sql`document->>'status'`),
    requestId: text("request_id").notNull().unique(),
    requestHash: text("request_hash").notNull(),
    tokenVersion: integer("token_version").notNull().default(1),
    resourceId: text("resource_id")
      .notNull()
      .references(() => reservationResources.id),
    serviceId: text("service_id")
      .notNull()
      .references(() => reservationServices.id),
    startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
    occupiedEnd: integer("occupied_end", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    check("reservations_booking_check", sql`${t.occupiedEnd} > ${t.startsAt}`),
    index("reservations_booking_range").on(t.startsAt, t.occupiedEnd),
    index("reservations_booking_resource").on(t.resourceId),
  ],
);

export const reservationNotifications = sqliteTable(
  "reservations_notification",
  {
    id: text("id").primaryKey(),
    reservationId: text("reservation_id")
      .notNull()
      .references(() => reservations.id),
    version: integer("version").notNull(),
    kind: text("kind")
      .$type<"booked" | "rescheduled" | "confirmed" | "rejected" | "cancelled" | "link">()
      .notNull(),
    document: text("document", { mode: "json" }).$type<Reservation>().notNull(),
    attempts: integer("attempts").notNull().default(0),
    nextAttempt: integer("next_attempt", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
    leaseUntil: integer("lease_until", { mode: "timestamp_ms" }),
    leaseId: text("lease_id"),
    sentAt: integer("sent_at", { mode: "timestamp_ms" }),
    error: text("error"),
  },
  (t) => [
    unique("reservations_notification_reservation_id_version_key").on(t.reservationId, t.version),
    index("reservations_notification_due").on(t.sentAt, t.nextAttempt),
  ],
);

export type ReservationRecord = typeof reservations.$inferSelect;
export type ReservationNotificationRecord = typeof reservationNotifications.$inferSelect;
export type ReservationSettingsRecord = typeof reservationSettings.$inferSelect;
export type ReservationResourceRecord = typeof reservationResources.$inferSelect;
export type ReservationServiceRecord = typeof reservationServices.$inferSelect;
