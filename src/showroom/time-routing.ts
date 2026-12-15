import { notFound } from "@tanstack/react-router";
import { z } from "zod";

import { monday } from "@/components/plugins/time-tracking/model";
import {
  timeReportFilters,
  type TimeReportFilters,
} from "@/components/plugins/time-tracking/report";

export const timeSections = ["dashboard", "tracking", "vacations", "public-holidays"] as const;
export type TimeSection = (typeof timeSections)[number];
export type PreviewRole = "employee" | "manager" | "admin";

export function timeSection(segment?: string): TimeSection {
  if (segment === "categories") return "tracking";
  const section = z.enum(timeSections).safeParse(segment || "dashboard");
  if (!section.success) throw notFound();
  return section.data;
}

export function timeSearch(s: Record<string, unknown>): TimeReportFilters & {
  week?: string;
  role?: PreviewRole;
  employee?: string;
} {
  const week = z.iso.date().safeParse(s.week);
  return {
    ...timeReportFilters.parse(s),
    week: week.success ? monday(week.data) : undefined,
    role: s.role === "manager" || s.role === "admin" ? s.role : undefined,
    employee: typeof s.employee === "string" && s.role === "admin" ? s.employee : undefined,
  };
}
