import { z } from "zod";

import { projectStatuses } from "@/components/plugins/projects/types";

export const projectStatusSchema = z.enum(projectStatuses);
export const projectInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  status: projectStatusSchema.default("draft"),
  description: z
    .string()
    .trim()
    .max(5000)
    .transform((value) => value || null),
});
