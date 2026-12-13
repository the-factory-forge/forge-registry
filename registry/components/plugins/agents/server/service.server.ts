import { createHash, randomUUID } from "node:crypto";

import { z } from "zod";

import {
  createAgentExecutor,
  agentSnapshot,
  actionMessage,
  parse,
  toolResult,
} from "@/components/plugins/agents/server/execution.server";
export { agentSnapshot } from "@/components/plugins/agents/server/execution.server";

import { agentOperation } from "@/components/plugins/agents/server/tools";
import type {
  AgentActor,
  AgentAttachmentStore,
  AgentFiles,
  AgentRecord,
  AgentRuntime,
  AgentServerOperation,
  AgentsStore,
  AgentStoredAttachment,
  AgentTool,
} from "@/components/plugins/agents/server/types";
import {
  AgentsError,
  type AgentAttachment,
  type AgentConversation,
  type AgentEvent,
  type AgentMessage,
} from "@/components/plugins/agents/types";
import { storageFilename } from "@/components/utils/storage-filename";

const allDomainsId = "assistant";
const id = z.string().min(1).max(250);
const sendInput = z.object({
  conversationId: id,
  requestId: id,
  text: z.string().trim().max(32000),
  attachmentIds: z.array(id).max(10),
  locale: z
    .string()
    .max(64)
    .refine((value) => {
      try {
        return Intl.getCanonicalLocales(value).length === 1;
      } catch {
        return false;
      }
    })
    .optional(),
  resume: z.boolean().default(false),
  webSearch: z.boolean().default(false),
});
const searchResults = z
  .array(
    z.object({
      title: z.string().min(1).max(500),
      url: z.url({ protocol: /^https?$/ }).max(2048),
      snippet: z.string().max(4000),
    }),
  )
  .max(20);
const attachmentInput = z.object({
  conversationId: id,
  name: z.string().min(1).max(250),
  contentType: z.string().regex(/^[\w.+-]+\/[\w.+-]+$/),
  bytes: z.instanceof(Uint8Array),
});
const prefixSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\/agents\/$/);
const message = (
  role: AgentMessage["role"],
  text: string,
  attachments: AgentAttachment[] = [],
): AgentMessage => ({ id: randomUUID(), role, text, attachments });
const metadata = ({ id, name, size, contentType }: AgentAttachment): AgentAttachment => ({
  id,
  name,
  size,
  contentType,
});
function publicConversation(record: AgentRecord): AgentConversation {
  return {
    id: record.id,
    operationId: record.operationId,
    title: record.title,
    updatedAt: record.updatedAt,
    messages: record.messages.map(({ id, role, text, attachments, download, webSearch }) => ({
      id,
      role,
      text,
      attachments,
      download,
      ...(webSearch && { webSearch }),
    })),
    actions: record.actions.map(({ id, messageId, preview, status, result, resultHref }) => ({
      id,
      messageId,
      preview,
      status,
      result,
      resultHref,
    })),
    running: !!record.run,
    canResume: record.canResume,
  };
}
export interface AgentsServiceOptions<Context> {
  store: AgentsStore;
  runtime?: AgentRuntime;
  operations: readonly AgentServerOperation<Context>[];
  /** Resolve a fresh staff session. Return null for customers, anonymous or disabled accounts. */
  actor(context: Context): Promise<AgentActor | null>;
  attachments?: AgentAttachmentStore;
  maxAttachmentBytes?: number;
  /** Resolve a host route from a successful service result, never from model output. */
  resultHref?(
    context: Context,
    action: { operationId: string; tool: string; input: unknown; result: unknown },
  ): string | null | undefined;
}

export function createAgentsService<Context>(options: AgentsServiceOptions<Context>) {
  const { store, runtime } = options;
  const maxAttachmentBytes = parse(
    z.number().int().positive().safe(),
    options.maxAttachmentBytes ?? 25 * 1024 * 1024,
  );
  const operations = new Map(options.operations.map((operation) => [operation.id, operation]));
  if (operations.size !== options.operations.length) throw new AgentsError("INVALID");
  for (const operation of operations.values()) {
    parse(id, operation.id);
    if (new Set(operation.tools.map((tool) => tool.name)).size !== operation.tools.length)
      throw new AgentsError("INVALID");
  }
  if (options.attachments) parse(prefixSchema, options.attachments.keyPrefix);
  // A registered operation keeps its ID, including existing host-defined assistants.
  const combinedTools = new Map<
    string,
    { operation: AgentServerOperation<Context>; tool: AgentTool<Context> }
  >();
  const domains = operations.has(allDomainsId)
    ? []
    : options.operations.map((operation) => ({
        operation,
        tools: operation.tools
          .filter((tool) => options.attachments || !tool.requiresAttachments)
          .map((tool) => {
            // Stored proposals and downloads must stay tied to their source when other domains change.
            const suffix = createHash("sha256")
              .update(JSON.stringify([operation.id, tool.name]))
              .digest("hex")
              .slice(0, 24);
            const name = `${tool.name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 39)}_${suffix}`;
            combinedTools.set(name, { operation, tool });
            const authorized = async (context: Context) =>
              !tool.authorize || (await tool.authorize(context));
            const combined: AgentTool<Context> = {
              ...tool,
              name,
              description: `${operation.label}: ${tool.description}`,
              authorize: async (context) =>
                (await operation.authorize(context)) && (await authorized(context)),
            };
            return { combined, authorized };
          }),
      }));
  const allDomains = agentOperation<Context>(
    allDomainsId,
    "All domains",
    async (context) => {
      const actor = await options.actor(context);
      if (!actor || actor.connection) return false;
      for (const { operation, tools } of domains) {
        if (!tools.length || !(await operation.authorize(context))) continue;
        for (const { authorized } of tools) if (await authorized(context)) return true;
      }
      return false;
    },
    domains.flatMap(({ tools }) => tools.map(({ combined }) => combined)),
  );
  allDomains.description = "Work across authorized domains in one conversation.";

  async function turnTools(context: Context, operation: AgentServerOperation<Context>) {
    if (operation === allDomains) {
      const available = await Promise.all(
        domains.map(async ({ operation: source, tools }) => {
          if (!tools.length || !(await source.authorize(context))) return [];
          return Promise.all(
            tools.map(async ({ combined, authorized }) =>
              (await authorized(context)) ? combined : null,
            ),
          );
        }),
      );
      return available.flat().filter((tool) => tool !== null);
    }
    return (
      await Promise.all(
        operation.tools.map(async (tool) =>
          !tool.authorize || (await tool.authorize(context)) ? tool : null,
        ),
      )
    ).filter((tool) => tool !== null);
  }

  async function owner(context: Context) {
    const actor = await options.actor(context);
    if (!actor) throw new AgentsError("FORBIDDEN");
    return parse(id, actor.id);
  }
  async function permit(context: Context, operationId: string) {
    const requested = parse(id, operationId);
    const operation = operations.get(requested) ?? (requested === allDomainsId ? allDomains : null);
    if (!operation || !(await operation.authorize(context))) throw new AgentsError("FORBIDDEN");
    return operation;
  }
  async function access(context: Context, conversationId: string) {
    const ownerId = await owner(context);
    const record = await store.get(parse(id, conversationId), ownerId);
    if (!record) throw new AgentsError("NOT_FOUND");
    const actor = await options.actor(context);
    if (!actor || agentSnapshot(actor.connection) !== agentSnapshot(record.connection))
      throw new AgentsError("NOT_FOUND");
    const operation = await permit(context, record.operationId);
    return { ownerId, operation, record };
  }
  function files(context: Context, conversationId: string): AgentFiles {
    return {
      async get(attachmentId) {
        const { ownerId, record } = await access(context, conversationId);
        if (record.deleting) throw new AgentsError("NOT_FOUND");
        const row = await store.getAttachment(parse(id, attachmentId), ownerId);
        if (!row || row.state !== "ready") throw new AgentsError("NOT_FOUND");
        if (row.conversationId !== conversationId) {
          // External proposals may reference staged files from the same owner and connection only.
          if (!record.connection) throw new AgentsError("NOT_FOUND");
          await access(context, row.conversationId);
        }
        if (!options.attachments) throw new AgentsError("STORAGE");
        try {
          const bytes = await options.attachments.get(row.key);
          if (
            bytes.length !== row.size ||
            createHash("sha256").update(bytes).digest("hex") !== row.sha256
          )
            throw new AgentsError("STORAGE");
          return { metadata: metadata(row), bytes };
        } catch {
          throw new AgentsError("STORAGE");
        }
      },
    };
  }
  function change<T>(conversationId: string, ownerId: string, update: (record: AgentRecord) => T) {
    return store.change(conversationId, ownerId, (record) => {
      const result = update(record);
      record.updatedAt = new Date().toISOString();
      return result;
    });
  }
  async function get(context: Context, conversationId: string) {
    const { ownerId, record: current } = await access(context, conversationId);
    if (!current.run || Date.now() - Date.parse(current.run.startedAt) <= 120000)
      return publicConversation(current);
    return change(conversationId, ownerId, (record) => {
      // A lost request never licenses replay of a write that may already have reached its provider.
      if (record.run && Date.now() - Date.parse(record.run.startedAt) > 120000) {
        for (const action of record.actions)
          if (action.status === "executing") action.status = "unresolved";
        record.run = null;
        record.canResume = !record.actions.some((action) => action.status === "unresolved");
      }
      return publicConversation(record);
    });
  }
  async function cleanup(conversationId: string, ownerId: string) {
    const current = await store.get(conversationId, ownerId);
    for (const row of await store.attachments(conversationId, ownerId)) {
      if (row.state !== "cleanup" && !(row.state === "uploading" && current?.run?.id !== row.id))
        continue;
      if (!options.attachments) throw new AgentsError("STORAGE");
      try {
        await options.attachments.remove(row.key);
        await store.removeAttachment(row.id, ownerId);
      } catch {
        throw new AgentsError("STORAGE");
      }
    }
  }
  async function removeOwned(conversationId: string, ownerId: string) {
    await change(conversationId, ownerId, (record) => {
      if (record.run || record.actions.some((action) => action.status === "unresolved"))
        throw new AgentsError("BUSY");
      record.deleting = true;
      for (const action of record.actions)
        if (action.status === "pending") action.status = "rejected";
    });
    for (const row of await store.attachments(conversationId, ownerId))
      await store.putAttachment({ ...row, state: "cleanup" });
    await cleanup(conversationId, ownerId);
    await store.remove(conversationId, ownerId);
  }
  async function remove(context: Context, conversationId: string) {
    const { ownerId } = await access(context, conversationId);
    await removeOwned(conversationId, ownerId);
  }
  async function* send(
    context: Context,
    raw: unknown,
    signal: AbortSignal,
  ): AsyncGenerator<AgentEvent> {
    if (!runtime) throw new AgentsError("NOT_CONFIGURED");
    const input = parse(sendInput, raw);
    const { ownerId, operation } = await access(context, input.conversationId);
    const conversationId = input.conversationId;
    const attachments: AgentAttachment[] = [];
    for (const attachmentId of input.attachmentIds)
      attachments.push((await files(context, conversationId).get(attachmentId)).metadata);
    const runId = randomUUID();
    const started = await change(conversationId, ownerId, (record) => {
      if (record.requests.includes(input.requestId)) return false;
      if (record.deleting) throw new AgentsError("NOT_FOUND");
      if (record.run) throw new AgentsError("BUSY");
      if (record.actions.some((action) => action.status === "pending"))
        throw new AgentsError("PENDING");
      if (record.actions.some((action) => action.status === "unresolved"))
        throw new AgentsError("UNRESOLVED");
      if (record.requests.length >= 1000) throw new AgentsError("LIMIT");
      if (input.webSearch) {
        if (input.resume || !input.text) throw new AgentsError("INVALID");
        if (!operation.searchWeb) throw new AgentsError("NOT_CONFIGURED");
      }
      if (input.resume) {
        if (!record.canResume || input.text || attachments.length) throw new AgentsError("INVALID");
      } else {
        if (!input.text && !attachments.length) throw new AgentsError("INVALID");
        record.messages.push({
          ...message("user", input.text, attachments),
          ...(input.webSearch && { webSearch: true }),
        });
        if (record.messages.length === 1)
          record.title = input.text.slice(0, 80) || attachments[0].name;
      }
      record.requests.push(input.requestId);
      record.run = { id: runId, startedAt: new Date().toISOString() };
      record.canResume = false;
      return true;
    });
    if (!started) {
      yield { type: "conversation", conversation: await get(context, conversationId) };
      return;
    }
    let partial = "";
    let completed = false;
    const checkRun = async () => {
      signal.throwIfAborted();
      const current = await access(context, conversationId);
      if (current.record.run?.id !== runId) throw new AgentsError("BUSY");
      if (current.record.actions.some((action) => action.status === "unresolved"))
        throw new AgentsError("UNRESOLVED");
      return current.record;
    };
    const flush = async () => {
      if (!partial) return;
      const text = partial;
      partial = "";
      await change(conversationId, ownerId, (record) => {
        if (record.run?.id !== runId) throw new AgentsError("BUSY");
        record.messages.push(message("assistant", text));
      });
    };
    try {
      const conversation = await get(context, conversationId);
      yield { type: "conversation", conversation };
      const last = conversation.messages.at(-1);
      if (last?.role === "user" && last.webSearch) {
        await checkRun();
        if (!operation.searchWeb) throw new AgentsError("NOT_CONFIGURED");
        const results = searchResults.parse(await operation.searchWeb(context, last.text, signal));
        await checkRun();
        await change(conversationId, ownerId, (record) => {
          if (record.run?.id !== runId) throw new AgentsError("BUSY");
          const entry = message("tool", toolResult(results));
          entry.tool = { callId: randomUUID(), name: "web_search", input: { query: last.text } };
          record.messages.push(entry);
        });
      }
      for (let step = 0; step < 12; step++) {
        const record = await checkRun();
        let called = false;
        let providerContext: unknown;
        const tools = await turnTools(context, operation);
        const sourceInstructions =
          operation === allDomains
            ? new Set(tools.map((tool) => combinedTools.get(tool.name)?.operation.instructions))
            : [];
        const instructions = [operation.instructions, ...sourceInstructions]
          .filter(Boolean)
          .join("\n\n");
        for await (const event of runtime.stream({
          instructions: input.locale
            ? `${instructions} Current interface locale: ${input.locale}. Use it as the default reply language for ambiguous greetings, test messages or nonsensical text. Adapt when the user clearly uses or explicitly requests another language. Determine the user's language from user messages, not previous assistant replies or tool output.`
            : instructions,
          messages: record.messages,
          tools: tools.map((tool) => ({
            name: tool.name,
            description: tool.description,
            inputSchema: z.toJSONSchema(tool.schema, { io: "input" }),
          })),
          signal,
        })) {
          await checkRun();
          if (event.type === "provider-context") {
            providerContext = event.value;
            continue;
          }
          if (event.type === "text") {
            if (typeof event.text !== "string" || partial.length + event.text.length > 128000)
              throw new AgentsError("LIMIT");
            partial += event.text;
            yield { type: "text", text: event.text };
            continue;
          }
          const tool = operation.tools.find((tool) => tool.name === event.name);
          if (!tool) throw new AgentsError("INVALID");
          const args = parse(tool.schema, event.input);
          const callId = parse(id, event.callId ?? randomUUID());
          await flush();
          if (tool.kind === "write") {
            const prepared = await executor.prepare(
              context,
              tool,
              args,
              files(context, conversationId),
              (await checkRun()).messages.at(-1)!.id,
              callId,
            );
            await checkRun();
            await change(conversationId, ownerId, (current) => {
              if (current.run?.id !== runId) throw new AgentsError("BUSY");
              if (providerContext !== undefined)
                prepared.providerContext = {
                  value: providerContext,
                  replaces: current.messages.slice(record.messages.length).map((entry) => entry.id),
                };
              current.actions.push(prepared);
            });
            completed = true;
            return;
          }
          const result = await executor.read(context, tool, args, files(context, conversationId));
          await checkRun();
          await change(conversationId, ownerId, (current) => {
            if (current.run?.id !== runId) throw new AgentsError("BUSY");
            const entry = message("tool", `${tool.name}: ${toolResult(result)}`);
            entry.tool = { callId, name: tool.name, input: args };
            if (providerContext !== undefined)
              entry.providerContext = {
                value: providerContext,
                replaces: current.messages.slice(record.messages.length).map((entry) => entry.id),
              };
            if (tool.download) {
              entry.download = true;
              current.downloads[entry.id] = { tool: tool.name, input: args };
            }
            current.messages.push(entry);
          });
          called = true;
          break;
        }
        await flush();
        if (!called) {
          if (providerContext !== undefined)
            await change(conversationId, ownerId, (current) => {
              if (current.run?.id !== runId) throw new AgentsError("BUSY");
              if (current.messages.length > record.messages.length)
                current.messages.at(-1)!.providerContext = {
                  value: providerContext,
                  replaces: current.messages
                    .slice(record.messages.length, -1)
                    .map((entry) => entry.id),
                };
            });
          completed = true;
          return;
        }
      }
      throw new AgentsError("LIMIT");
    } catch (error) {
      if (signal.aborted) return;
      throw error instanceof AgentsError ? error : new AgentsError("RUNTIME");
    } finally {
      await flush();
      await change(conversationId, ownerId, (record) => {
        if (record.run?.id === runId) {
          record.run = null;
          record.canResume = !completed;
        }
      });
      // Async-generator return skips further yields; the client reloads durable state on completion.
    }
  }
  async function attach(context: Context, raw: unknown) {
    const input = parse(attachmentInput, raw);
    if (input.bytes.length > maxAttachmentBytes) throw new AgentsError("LIMIT");
    const { ownerId } = await access(context, input.conversationId);
    const attachmentStore = options.attachments;
    if (!attachmentStore) throw new AgentsError("STORAGE");
    const attachmentId = randomUUID();
    await change(input.conversationId, ownerId, (record) => {
      if (record.deleting) throw new AgentsError("NOT_FOUND");
      if (record.run) throw new AgentsError("BUSY");
      record.run = { id: attachmentId, startedAt: new Date().toISOString() };
    });
    const extension =
      input.name
        .split(".")
        .at(-1)
        ?.replace(/[^a-zA-Z0-9]/g, "")
        .toLowerCase() || "bin";
    const row: AgentStoredAttachment = {
      id: attachmentId,
      ownerId,
      conversationId: input.conversationId,
      name: input.name,
      contentType: input.contentType,
      size: input.bytes.length,
      key: `${attachmentStore.keyPrefix}${input.conversationId}/${attachmentId}/${storageFilename(input.name, "attachment", extension)}`,
      state: "uploading",
      sha256: createHash("sha256").update(input.bytes).digest("hex"),
    };
    try {
      await store.putAttachment(row);
      await attachmentStore.put(row.key, input.bytes, input.contentType);
      const current = await access(context, input.conversationId);
      if (current.record.deleting || current.record.run?.id !== attachmentId)
        throw new AgentsError("BUSY");
      await store.putAttachment({ ...row, state: "ready" });
      return metadata(row);
    } catch {
      await store.putAttachment({ ...row, state: "cleanup" });
      await cleanup(input.conversationId, ownerId).catch(() => {});
      throw new AgentsError("STORAGE");
    } finally {
      await change(input.conversationId, ownerId, (record) => {
        if (record.run?.id === attachmentId) record.run = null;
      });
    }
  }
  const executor = createAgentExecutor({
    access,
    change,
    get,
    files,
    resultHref(context, action) {
      const source = action.operationId === allDomainsId && combinedTools.get(action.tool);
      return options.resultHref?.(
        context,
        source ? { ...action, operationId: source.operation.id, tool: source.tool.name } : action,
      );
    },
  });
  async function connectionActor(context: Context) {
    const actor = await options.actor(context);
    if (!actor?.connection) throw new AgentsError("FORBIDDEN");
    return {
      id: parse(id, actor.id),
      connection: {
        id: parse(id, actor.connection.id),
        clientId: parse(id, actor.connection.clientId),
      },
    };
  }
  function externalFiles(context: Context): AgentFiles {
    return {
      async get(attachmentId) {
        const actor = await connectionActor(context);
        const row = await store.getAttachment(parse(id, attachmentId), actor.id);
        if (!row) throw new AgentsError("NOT_FOUND");
        return files(context, row.conversationId).get(attachmentId);
      },
    };
  }
  return {
    /** Trusted external adapter entry point. Identity and connection come only from the host. */
    external(context: Context) {
      async function proposal(proposalId: string) {
        await connectionActor(context);
        const conversation = await get(context, parse(id, proposalId));
        const action = conversation.actions[0];
        if (!action) throw new AgentsError("NOT_FOUND");
        return { proposalId: conversation.id, operationId: conversation.operationId, ...action };
      }
      return {
        async stage(raw: unknown) {
          const input = parse(
            attachmentInput
              .omit({ conversationId: true })
              .extend({ operationId: id, requestId: id }),
            raw,
          );
          const actor = await connectionActor(context);
          await permit(context, input.operationId);
          // Proposals expire in 30 minutes; abandoned staging is reclaimed on the owner's next upload.
          const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
          for (const expired of (await store.expiredStaging?.(actor.id, cutoff)) ?? [])
            await removeOwned(expired, actor.id);
          const conversationId = createHash("sha256")
            .update(
              JSON.stringify([
                actor.id,
                actor.connection,
                "file",
                input.operationId,
                input.requestId,
              ]),
            )
            .digest("hex");
          await store.create({
            id: conversationId,
            ownerId: actor.id,
            connection: actor.connection,
            operationId: input.operationId,
            title: "File transfer",
            updatedAt: new Date().toISOString(),
            messages: [],
            actions: [],
            run: null,
            requests: [],
            downloads: {},
            canResume: false,
          });
          await access(context, conversationId);
          const ready = (await store.attachments(conversationId, actor.id)).find(
            (file) => file.state === "ready",
          );
          if (ready) {
            if (
              ready.name !== input.name ||
              ready.contentType !== input.contentType ||
              ready.sha256 !== createHash("sha256").update(input.bytes).digest("hex")
            )
              throw new AgentsError("INVALID");
            await files(context, conversationId).get(ready.id);
            return metadata(ready);
          }
          return attach(context, { ...input, conversationId });
        },
        async discard(attachmentId: string) {
          const actor = await connectionActor(context);
          const row = await store.getAttachment(parse(id, attachmentId), actor.id);
          if (!row) throw new AgentsError("NOT_FOUND");
          const { record } = await access(context, row.conversationId);
          if (!record.connection || record.actions.length) throw new AgentsError("FORBIDDEN");
          await remove(context, row.conversationId);
        },
        async read(operationId: string, toolName: string, input: unknown) {
          await connectionActor(context);
          const operation = await permit(context, operationId);
          const tool = operation.tools.find((tool) => tool.name === toolName);
          if (!tool) throw new AgentsError("INVALID");
          return executor.read(context, tool, input, externalFiles(context));
        },
        async propose(operationId: string, toolName: string, raw: unknown, requestId: string) {
          const actor = await connectionActor(context);
          const operation = await permit(context, operationId);
          const tool = operation.tools.find((tool) => tool.name === toolName);
          if (!tool || tool.kind !== "write") throw new AgentsError("INVALID");
          const input = parse(tool.schema, raw);
          const proposalId = createHash("sha256")
            .update(JSON.stringify([actor.id, actor.connection, operationId, parse(id, requestId)]))
            .digest("hex");
          if (!(await store.get(proposalId, actor.id))) {
            const messageId = randomUUID();
            const action = await executor.prepare(
              context,
              tool,
              input,
              externalFiles(context),
              messageId,
              requestId,
            );
            action.expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
            await connectionActor(context);
            await permit(context, operationId);
            await store.create({
              id: proposalId,
              ownerId: actor.id,
              connection: actor.connection,
              operationId,
              title: action.preview.title,
              updatedAt: new Date().toISOString(),
              messages: [],
              actions: [action],
              run: null,
              requests: [requestId],
              downloads: {},
              canResume: false,
            });
          }
          const { record } = await access(context, proposalId);
          const existing = record.actions[0];
          if (existing?.tool !== toolName || agentSnapshot(existing.input) !== agentSnapshot(input))
            throw new AgentsError("INVALID");
          return proposal(proposalId);
        },
        proposal,
        async decide(raw: unknown) {
          const input = parse(
            z.object({ proposalId: id, approve: z.boolean(), review: z.unknown() }).strict(),
            raw,
          );
          const current = await proposal(input.proposalId);
          if (agentSnapshot(current.preview) !== agentSnapshot(input.review))
            throw new AgentsError("INVALID");
          await executor.decide(context, {
            conversationId: input.proposalId,
            actionId: current.id,
            approve: input.approve,
          });
          return proposal(input.proposalId);
        },
      };
    },
    client(context: Context) {
      return {
        async operations() {
          await owner(context);
          const allowed = await Promise.all(
            (allDomains.tools.length
              ? [allDomains, ...options.operations]
              : options.operations
            ).map(async (operation) =>
              (await operation.authorize(context))
                ? {
                    id: operation.id,
                    label: operation.label,
                    description: operation.description,
                    attachmentOptions: operation.attachmentOptions,
                    ...(operation.searchWeb && { supportsWebSearch: true }),
                  }
                : null,
            ),
          );
          return allowed.filter((operation) => operation !== null);
        },
        async list(operationId: string) {
          const ownerId = await owner(context);
          if ((await options.actor(context))?.connection) throw new AgentsError("FORBIDDEN");
          await permit(context, operationId);
          return (await store.list(ownerId, operationId)).map(
            ({ id, title, operationId, updatedAt }) => ({ id, title, operationId, updatedAt }),
          );
        },
        async create(operationId: string) {
          const ownerId = await owner(context);
          if ((await options.actor(context))?.connection) throw new AgentsError("FORBIDDEN");
          await permit(context, operationId);
          const record: AgentRecord = {
            id: randomUUID(),
            ownerId,
            operationId,
            title: "",
            updatedAt: new Date().toISOString(),
            messages: [],
            actions: [],
            run: null,
            requests: [],
            downloads: {},
            canResume: false,
          };
          await store.create(record);
          return publicConversation(record);
        },
        get: (conversationId: string) => get(context, conversationId),
        send: (input: unknown, signal: AbortSignal) => send(context, input, signal),
        decide: (input: unknown) => executor.decide(context, input),
        remove: (conversationId: string) => remove(context, conversationId),
        attach: (input: unknown) => attach(context, input),
        attachment: (conversationId: string, attachmentId: string) =>
          files(context, conversationId).get(attachmentId),
        async download(conversationId: string, messageId: string) {
          const { record, operation } = await access(context, conversationId);
          const download = record.downloads[parse(id, messageId)];
          const tool = download && operation.tools.find((tool) => tool.name === download.tool);
          if (!tool || tool.kind !== "read" || !tool.download) throw new AgentsError("NOT_FOUND");
          if (tool.authorize && !(await tool.authorize(context)))
            throw new AgentsError("FORBIDDEN");
          return tool.download(context, parse(tool.schema, download.input));
        },
        async cleanup(conversationId: string) {
          const { ownerId } = await access(context, conversationId);
          await cleanup(conversationId, ownerId);
        },
      };
    },
    /** Trusted account-deletion hook. Disable the account first and reconcile in-flight writes. */
    async removeOwner(ownerId: string) {
      parse(id, ownerId);
      for (;;) {
        const ids = await store.owned(ownerId);
        if (!ids.length) return;
        for (const conversationId of ids) await removeOwned(conversationId, ownerId);
      }
    },
    /** Trusted host reconciliation only: verify the actual plugin state before supplying the result. */
    async reconcile(ownerId: string, conversationId: string, actionId: string, result: string) {
      await change(parse(id, conversationId), parse(id, ownerId), (record) => {
        const action = record.actions.find((action) => action.id === actionId);
        if (!action || action.status !== "unresolved") throw new AgentsError("INVALID");
        action.status = "succeeded";
        action.result = result;
        const existing = [...record.messages]
          .reverse()
          .find((entry) => entry.tool?.callId === action.callId);
        if (existing) existing.text = `${action.tool}: Host reconciliation: ${result}`;
        else record.messages.push(actionMessage(action, `Host reconciliation: ${result}`));
        record.canResume = true;
      });
    },
  };
}
