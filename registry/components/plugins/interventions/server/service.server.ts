import { randomUUID } from "node:crypto";

import { and, asc, desc, eq, or } from "drizzle-orm";
import { z } from "zod";

import {
  interventionDraftSchema,
  type Intervention,
} from "@/components/plugins/interventions/model";
import { interventions } from "@/components/plugins/interventions/server/schema";
import {
  matchesPattern,
  containsPattern,
  directoryQuerySchema,
  type PluginDatabase,
  type DatabaseTransaction,
} from "@/components/utils/database";

const listSchema = directoryQuerySchema.extend({
  sort: z
    .object({
      field: z.enum(["title", "startsAt", "location"]),
      direction: z.enum(["asc", "desc"]),
    })
    .optional(),
});
/** Resolve directory IDs and return only guests the host permits for this actor. */
export function createInterventionsService<Actor>(options: {
  db: PluginDatabase;
  authorize: (actor: Actor, action: "read" | "write") => Promise<boolean>;
  people: (
    actor: Actor,
    tx: DatabaseTransaction,
    ids: string[],
    guests: Intervention["participants"],
  ) => Promise<Intervention["participants"]>;
}) {
  async function allow(actor: Actor, action: "read" | "write") {
    if (!(await options.authorize(actor, action))) throw new Error("FORBIDDEN");
  }
  const present = (row: typeof interventions.$inferSelect): Intervention => ({
    ...row,
    startsAt: new Date(row.startsAt).toISOString(),
    endsAt: new Date(row.endsAt).toISOString(),
  });
  async function validated(actor: Actor, tx: DatabaseTransaction, input: unknown) {
    const draft = interventionDraftSchema.parse(input);
    const ids = draft.participants.filter((p) => !p.external).map((p) => p.id);
    const guests = draft.participants.filter((p) => p.external);
    const requested = new Map(draft.participants.map((p) => [p.id, p]));
    const people = await options.people(actor, tx, ids, guests);
    if (
      people.length !== requested.size ||
      people.some(
        (p) =>
          !requested.has(p.id) ||
          requested.get(p.id)?.external !== p.external ||
          requested.get(p.id)?.customerId !== p.customerId,
      )
    )
      throw new Error("FORBIDDEN");
    const leadId = draft.participants.find((p) => p.lead)?.id;
    const resolved = interventionDraftSchema.parse({
      ...draft,
      participants: people.map((person) => ({
        ...person,
        invitation: requested.get(person.id)?.invitation,
        contact: requested.get(person.id)?.contact,
        phone: requested.get(person.id)?.phone ?? person.phone,
        lead: person.id === leadId ? true : undefined,
      })),
    });
    return {
      ...resolved,
      startsAt: new Date(resolved.startsAt),
      endsAt: new Date(resolved.endsAt),
    };
  }
  return {
    async list(actor: Actor, input: unknown = {}) {
      await allow(actor, "read");
      const q = listSchema.parse(input);
      const column = interventions[q.sort?.field ?? "startsAt"];
      const rows = await options.db
        .select()
        .from(interventions)
        .where(
          q.search
            ? or(
                matchesPattern(interventions.title, containsPattern(q.search)),
                matchesPattern(interventions.location, containsPattern(q.search)),
              )
            : undefined,
        )
        .orderBy(q.sort?.direction === "desc" ? desc(column) : asc(column), asc(interventions.id))
        .limit(q.pageSize + 1)
        .offset(q.cursor);
      return {
        items: rows.slice(0, q.pageSize).map(present),
        nextCursor: rows.length > q.pageSize ? String(q.cursor + q.pageSize) : undefined,
      };
    },
    async get(actor: Actor, id: string) {
      await allow(actor, "read");
      z.uuid().parse(id);
      const [row] = await options.db.select().from(interventions).where(eq(interventions.id, id));
      if (!row) throw new Error("NOT_FOUND");
      return present(row);
    },
    async create(actor: Actor, input: unknown, id: string = randomUUID()) {
      await allow(actor, "write");
      z.uuid().parse(id);
      return options.db.transaction(async (tx) => {
        const draft = await validated(actor, tx, input);
        const [row] = await tx
          .insert(interventions)
          .values({ ...draft, id })
          .returning();
        return present(row);
      });
    },
    async save(actor: Actor, id: string, revision: number, input: unknown) {
      await allow(actor, "write");
      z.uuid().parse(id);
      z.number().int().positive().parse(revision);
      return options.db.transaction(async (tx) => {
        const draft = await validated(actor, tx, input);
        const [row] = await tx
          .update(interventions)
          .set({ ...draft, revision: revision + 1 })
          .where(and(eq(interventions.id, id), eq(interventions.revision, revision)))
          .returning();
        if (!row) throw new Error("intervention_conflict");
        return present(row);
      });
    },
  };
}
