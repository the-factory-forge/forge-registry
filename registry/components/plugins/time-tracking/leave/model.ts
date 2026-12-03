import { Temporal } from "temporal-polyfill";
import { z } from "zod";

export const vacationInput = z
  .object({
    from: z.iso.date(),
    through: z.iso.date(),
    days: z.number().positive().max(366).multipleOf(0.01),
  })
  .refine(
    ({ from, through, days }) =>
      through >= from &&
      from.slice(0, 4) === through.slice(0, 4) &&
      days <= Temporal.PlainDate.from(from).until(through).days + 1,
  );
export type VacationInput = z.infer<typeof vacationInput>;
export interface VacationRequest extends VacationInput {
  id: string;
  employeeId: string;
  status: "pending" | "approved" | "declined";
}
export interface LeaveYear {
  allowance: number | null;
  requests: VacationRequest[];
  holidays: { date: string; name: string }[];
}
export function vacationBalance(data: LeaveYear, today: string) {
  const approved = data.requests.filter((r) => r.status === "approved");
  const days = (rows: VacationRequest[]) =>
    Math.round(rows.reduce((sum, r) => sum + r.days, 0) * 100) / 100;
  return {
    taken: days(approved.filter((r) => r.through <= today)),
    remaining:
      data.allowance === null ? null : Math.round((data.allowance - days(approved)) * 100) / 100,
  };
}
