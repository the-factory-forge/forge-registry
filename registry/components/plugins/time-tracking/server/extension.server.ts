import { createHash } from "node:crypto";

import { z } from "zod";

import {
  storeExtensionId,
  unpackedExtensionId,
} from "@/components/plugins/time-tracking/browser-extension";
import {
  timerStartDetails,
  entryDetails,
  entryVersion,
  type TimeEntry,
} from "@/components/plugins/time-tracking/model";
import type { createTimeTrackingService } from "@/components/plugins/time-tracking/server/service.server";

const storeOrigin = `chrome-extension://${storeExtensionId}`;
const unpackedOrigin = `chrome-extension://${unpackedExtensionId}`;
// Older extension builds require a nonempty project ID and revisions under 4 KB.
function extensionVersion(entry: TimeEntry) {
  const version = entryVersion(entry);
  return version.length <= 4000
    ? version
    : "sha256:" + createHash("sha256").update(version).digest("hex");
}

const identity = z.string().min(1).max(250);
const version = z.string().min(1).max(8192);
const command = z.discriminatedUnion("action", [
  z
    .strictObject({
      action: z.literal("createAndStart"),
      actorId: identity,
      expected: version.nullable(),
      repo: z
        .string()
        .max(250)
        .regex(/^[a-z0-9_-]+\/(?!\.{1,2}$)[a-z0-9._-]{1,100}$/i),
      taskName: timerStartDetails.shape.taskName,
    })
    .refine(
      ({ repo, taskName }) =>
        taskName.slice(0, repo.length).toLowerCase() === repo.toLowerCase() &&
        /^#[1-9]\d* \S/.test(taskName.slice(repo.length)),
    ),
  z.strictObject({ action: z.literal("status") }),
  z.strictObject({ action: z.literal("state"), apiVersion: z.literal(2).optional() }),
  z.strictObject({
    action: z.literal("start"),
    actorId: identity,
    expected: version.nullable(),
    projectId: identity.nullable(),
    ...entryDetails.shape,
    taskName: entryDetails.shape.taskName.unwrap().default(""),
  }),
  z.strictObject({
    action: z.literal("update"),
    actorId: identity,
    expected: version,
    projectId: identity.nullable(),
    ...entryDetails.shape,
  }),
  z.strictObject({
    action: z.literal("createProject"),
    actorId: identity,
    name: z.string().trim().min(1).max(250),
  }),
  z.strictObject({
    action: z.literal("createCategory"),
    actorId: identity,
    name: z.string().trim().min(1).max(250),
  }),
  z.strictObject({ action: z.literal("deleteRunning"), actorId: identity, expected: version }),
  z.strictObject({
    action: z.literal("stop"),
    actorId: identity,
    expected: version,
    projectId: identity.nullable().optional(),
    ...entryDetails.shape,
  }),
]);

interface Options<TEmployee extends { id: string }> {
  extensionOrigin?: string;
  workspacePath?: string;
  /** Resolve a fresh, non-impersonated staff session and forward any renewed or cleared cookies. */
  authenticateSession(
    this: void,
    request: Request,
    appendSetCookie: (cookie: string) => void,
  ): Promise<TEmployee | null>;
  /** Opt in to background status by checking eligibility without renewing the session. */
  authenticateStatusSession?: Options<TEmployee>["authenticateSession"];
  projectOptions(
    this: void,
    actor: TEmployee,
  ): Promise<readonly { id: string; name: string; allowBillable?: boolean }[]>;
  running(this: void, actor: TEmployee): Promise<TimeEntry | null>;
  timer: ReturnType<typeof createTimeTrackingService<TEmployee>>["timer"];
  deleteRunning?: ReturnType<typeof createTimeTrackingService<TEmployee>>["deleteRunning"];
  categories?: {
    list(this: void, actor: TEmployee): Promise<readonly { id: string; name: string }[]>;
    create?: (this: void, actor: TEmployee, name: string) => Promise<{ id: string; name: string }>;
  };
  projectCreation?: {
    create?: (
      this: void,
      actor: TEmployee,
      name: string,
    ) => Promise<{ id: string; name: string; allowBillable?: boolean }>;
    canCreate(this: void, actor: TEmployee): boolean | Promise<boolean>;
    /** Recheck permission, repository match and timer revision in the project-and-timer transaction. */
    createAndStart(
      this: void,
      actor: TEmployee,
      repo: string,
      taskName: string,
      expected: string | null,
    ): Promise<void>;
  };
}

export function createTimeTrackingExtensionHandler<TEmployee extends { id: string }>({
  extensionOrigin = storeOrigin,
  workspacePath,
  authenticateSession,
  authenticateStatusSession,
  projectOptions,
  running,
  timer,
  deleteRunning,
  projectCreation,
  categories,
}: Options<TEmployee>) {
  z.string()
    .regex(/^(?:chrome-extension|moz-extension):\/\/[a-z0-9-]+$/)
    .parse(extensionOrigin);
  if (workspacePath)
    z.string()
      .regex(/^\/(?![/\\])[^\\]*$/)
      .parse(workspacePath);
  const origins = new Set([extensionOrigin]);
  if (extensionOrigin === unpackedOrigin) origins.add(storeOrigin);
  return async function handleTimeTrackingExtension(request: Request) {
    const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Origin" });
    const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
    const origin = request.headers.get("Origin");
    if (!origin || !origins.has(origin)) return fail(403, "FORBIDDEN");
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", "POST");
      headers.set("Access-Control-Allow-Headers", "Content-Type");
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "POST") {
      headers.set("Allow", "POST, OPTIONS");
      return fail(405, "METHOD_NOT_ALLOWED");
    }
    if (
      request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json"
    )
      return fail(415, "JSON_REQUIRED");

    try {
      if (!request.headers.get("Cookie") || request.headers.has("Authorization"))
        return fail(401, "UNAUTHENTICATED");
      const input = command.safeParse(await request.json().catch(() => null));
      const authenticate =
        input.success && input.data.action === "status"
          ? authenticateStatusSession
          : authenticateSession;
      if (!authenticate) return fail(400, "INVALID_REQUEST");
      const actor = await authenticate(request, (cookie) => headers.append("Set-Cookie", cookie));
      if (!actor) return fail(401, "UNAUTHENTICATED");
      if (!input.success) return fail(400, "INVALID_REQUEST");
      const data = input.data;
      if (data.action === "status") {
        return Response.json({ running: (await running(actor)) !== null }, { headers });
      }
      if (data.action === "state") {
        const [choices, entry, canCreate] = await Promise.all([
          projectOptions(actor),
          running(actor),
          projectCreation?.canCreate(actor),
        ]);
        if (data.apiVersion === 2) {
          const categoryOptions = (await categories?.list(actor)) ?? [];
          return Response.json(
            {
              apiVersion: 2,
              actorId: actor.id,
              ...(workspacePath && { workspaceUrl: workspacePath }),
              canCreateProject: !!canCreate && !!projectCreation?.create,
              canCreateIssueProject: !!canCreate,
              canCreateCategory: !!categories?.create,
              canDeleteRunning:
                !!deleteRunning &&
                !!entry &&
                (entry.projectId === null || choices.some((p) => p.id === entry.projectId)),
              projects: choices.map(({ id, name, allowBillable }) => ({
                id,
                name,
                ...(allowBillable !== undefined && { allowBillable }),
              })),
              categories: categoryOptions.map(({ id, name }) => ({ id, name })),
              running: entry
                ? {
                    id: entry.id,
                    projectId: entry.projectId,
                    start: entry.start,
                    taskName: entry.taskName ?? "",
                    categoryIds: entry.categoryIds ?? [],
                    billable: !!entry.billable,
                    version: extensionVersion(entry),
                  }
                : null,
            },
            { headers },
          );
        }
        return Response.json(
          {
            actorId: actor.id,
            ...(canCreate && { canCreateProject: true }),
            ...(deleteRunning &&
              entry &&
              (entry.projectId === null || choices.some(({ id }) => id === entry.projectId)) && {
                canDeleteRunning: true,
              }),
            projects: choices.map(({ id, name }) => ({ id, name })),
            running: entry
              ? {
                  projectId: entry.projectId ?? "__unassigned__",
                  taskName: entry.taskName ?? "",
                  version: extensionVersion(entry),
                }
              : null,
          },
          { headers },
        );
      }
      if (data.actorId !== actor.id) return fail(409, "STALE_ENTRY");
      if (data.action === "createProject") {
        if (!projectCreation?.create || !(await projectCreation.canCreate(actor)))
          return fail(403, "FORBIDDEN");
        const { id, name, allowBillable } = await projectCreation.create(actor, data.name);
        return Response.json(
          {
            ok: true,
            project: { id, name, ...(allowBillable !== undefined && { allowBillable }) },
          },
          { headers },
        );
      }
      if (data.action === "createCategory") {
        if (!categories?.create) return fail(403, "FORBIDDEN");
        const { id, name } = await categories.create(actor, data.name);
        return Response.json({ ok: true, category: { id, name } }, { headers });
      }
      let expected = data.expected;
      if (expected?.startsWith("sha256:")) {
        const entry = await running(actor);
        if (!entry || extensionVersion(entry) !== expected) return fail(409, "STALE_ENTRY");
        expected = entryVersion(entry);
      }
      if (data.action === "createAndStart") {
        if (!projectCreation || !(await projectCreation.canCreate(actor)))
          return fail(403, "FORBIDDEN");
        const entry = await running(actor);
        if ((entry ? entryVersion(entry) : null) !== expected) return fail(409, "STALE_ENTRY");
        await projectCreation.createAndStart(actor, data.repo, data.taskName, expected);
      } else if (data.action === "deleteRunning") {
        if (!deleteRunning) return fail(403, "FORBIDDEN");
        if (expected === null) return fail(400, "INVALID_REQUEST");
        await deleteRunning(actor, expected);
      } else if (data.action === "start") {
        await timer(
          actor,
          data.projectId,
          expected,
          {
            taskName: data.taskName,
            ...(data.categoryIds !== undefined && { categoryIds: data.categoryIds }),
            ...(data.billable !== undefined && { billable: data.billable }),
          },
          data.projectId === null ? "start" : "new-entry",
        );
      } else if (
        data.action === "update" ||
        (data.action === "stop" && data.projectId !== undefined)
      ) {
        const { taskName, categoryIds, billable } = data;
        await timer(
          actor,
          data.projectId ?? null,
          expected,
          {
            ...(taskName !== undefined && { taskName }),
            ...(categoryIds !== undefined && { categoryIds }),
            ...(billable !== undefined && { billable }),
          },
          data.action,
        );
      } else {
        await timer(actor, null, expected);
      }
      return Response.json({ ok: true }, { headers });
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "STALE_ENTRY") return fail(409, "STALE_ENTRY");
        if (error.message === "FORBIDDEN") return fail(403, "FORBIDDEN");
      }
      return fail(500, "TIMER_UNAVAILABLE");
    }
  };
}
