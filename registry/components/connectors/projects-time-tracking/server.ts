import { count, eq, sql } from "drizzle-orm";
import { z } from "zod";

import type {
  ProjectTimeDeletionClient,
  ProjectTimeDeletionDetails,
} from "@/components/connectors/projects-time-tracking/types";
import type { createTimeTrackingSchema } from "@/components/plugins/time-tracking/server/schema";
import { lockSharedCategories } from "@/components/utils/category-storage.server";
import type { DatabaseTransaction, PluginDatabase } from "@/components/utils/database";

const idSchema = z.string().min(1).max(250);
const entryCount = z.number().int().positive();
const choiceSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("delete"), count: entryCount }),
  z.object({ action: z.literal("transfer"), count: entryCount, targetId: idSchema }),
]);

export interface ProjectTimeDeletionOptions<Context> {
  db: PluginDatabase;
  timeEntries: ReturnType<typeof createTimeTrackingSchema>["timeEntries"];
  staff(
    this: void,
    context: Context,
    tx: DatabaseTransaction,
  ): Promise<{ id: string; admin: boolean } | null>;
  /** Check permission against the persisted source project. Reuse the write transaction on removal. */
  authorizeDelete(
    this: void,
    context: Context,
    id: string,
    tx: DatabaseTransaction,
    removing: boolean,
  ): Promise<boolean>;
  /** Include only authorized destinations that can accept these entries without changing billability. */
  transferTargets(
    this: void,
    context: Context,
    id: string,
    billable: boolean,
    tx: DatabaseTransaction,
  ): Promise<ProjectTimeDeletionDetails["targets"]>;
  /** Use this transaction for project deletion. Throw if deletion fails. */
  deleteProject(this: void, id: string, tx: DatabaseTransaction): Promise<void>;
}

export function createProjectTimeDeletion<Context>({
  db,
  timeEntries,
  staff,
  authorizeDelete,
  transferTargets,
  deleteProject,
}: ProjectTimeDeletionOptions<Context>) {
  async function summary(tx: DatabaseTransaction, context: Context, id: string, removing: boolean) {
    const actor = await staff(context, tx);
    if (!actor || !(await authorizeDelete(context, id, tx, removing))) return null;

    const [entries] = await tx
      .select({
        count: count(),
        otherStaff:
          sql<boolean>`coalesce(max(${timeEntries.employeeId} <> ${actor.id}), 0)`.mapWith(Boolean),
        billable: sql<boolean>`coalesce(max(${timeEntries.billable}), 0)`.mapWith(Boolean),
      })
      .from(timeEntries)
      .where(eq(timeEntries.projectId, id));

    return { ...entries, canManage: actor.admin || !entries.otherStaff };
  }

  async function destinations(
    tx: DatabaseTransaction,
    context: Context,
    id: string,
    billable: boolean,
  ) {
    return (await transferTargets(context, id, billable, tx)).filter((target) => target.id !== id);
  }

  return {
    client(context: Context): ProjectTimeDeletionClient {
      return {
        details(id) {
          idSchema.parse(id);
          return db.transaction(async (tx) => {
            const state = await summary(tx, context, id, false);
            if (!state) return null;
            const { count, canManage, billable } = state;
            const targets = count && canManage ? await destinations(tx, context, id, billable) : [];
            return { count, canManage, targets };
          });
        },
        remove(id, input) {
          idSchema.parse(id);
          const choice = choiceSchema.optional().parse(input);
          return db.transaction(async (tx) => {
            // Use the tracker’s lock order before the host locks the source project.
            await lockSharedCategories(tx);
            const state = await summary(tx, context, id, true);
            if (!state?.canManage) return "forbidden";
            if (state.count !== (choice?.count ?? 0)) return "changed";

            const entries = eq(timeEntries.projectId, id);
            if (choice?.action === "transfer") {
              const targets = await destinations(tx, context, id, state.billable);
              if (!targets.some((target) => target.id === choice.targetId)) return "invalid-target";
              await tx.update(timeEntries).set({ projectId: choice.targetId }).where(entries);
            } else if (choice?.action === "delete") {
              await tx.delete(timeEntries).where(entries);
            }
            await deleteProject(id, tx);
            return "deleted";
          });
        },
      };
    },
  };
}
