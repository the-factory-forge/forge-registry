export interface AgentOperation {
  id: string;
  label: string;
  description: string;
  supportsWebSearch?: boolean;
  attachmentOptions?: { label: string; crop?: { width: number; height: number } }[];
}
export type AgentModelProvider = "openai" | "anthropic" | "deepseek";
export interface AgentModelSettings {
  provider: AgentModelProvider;
  model: string;
}
export interface AgentModelOption {
  id: string;
  label: string;
}
/** Admin-only host transport. Never return the saved API key to the browser. */
export interface AgentsSettingsClient {
  get(): Promise<AgentModelSettings | null>;
  models(input: { provider: AgentModelProvider; token?: string }): Promise<AgentModelOption[]>;
  save(input: AgentModelSettings & { token?: string }): Promise<void>;
  remove(): Promise<void>;
}
export interface AgentAttachment {
  id: string;
  name: string;
  contentType: string;
  size: number;
}
export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "tool";
  /** This user message is also the explicit public web search query. */
  webSearch?: boolean;
  text: string;
  attachments: AgentAttachment[];
  download?: boolean;
  /** Lets provider adapters reconstruct the matching assistant tool call and tool result. */
  tool?: { callId: string; name: string; input: unknown };
  /** Server-only provider output replacing the listed assistant messages during replay. */
  providerContext?: { value: unknown; replaces: string[] };
}
export interface AgentPreview {
  title: string;
  target: string;
  changes: { label: string; before?: string; after: string }[];
  effects: string[];
  attachmentIds?: string[];
  /** File identity captured with the stored proposal, without bytes or storage URLs. */
  attachments?: AgentAttachment[];
}
export type AgentActionStatus =
  | "pending"
  | "executing"
  | "succeeded"
  | "rejected"
  | "stale"
  | "unresolved";
export interface AgentAction {
  id: string;
  messageId: string;
  preview: AgentPreview;
  status: AgentActionStatus;
  result?: string;
  resultHref?: string;
}
export interface AgentConversationSummary {
  id: string;
  operationId: string;
  title: string;
  updatedAt: string;
}
export interface AgentConversation extends AgentConversationSummary {
  messages: AgentMessage[];
  actions: AgentAction[];
  running: boolean;
  canResume: boolean;
}
export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "conversation"; conversation: AgentConversation };

/** Authenticated transport belongs to the host. Streams must close on AbortSignal. */
export interface AgentsClient {
  operations(): Promise<AgentOperation[]>;
  list(operationId: string): Promise<AgentConversationSummary[]>;
  create(operationId: string): Promise<AgentConversation>;
  get(id: string): Promise<AgentConversation>;
  remove(id: string): Promise<void>;
  send(
    input: {
      conversationId: string;
      requestId: string;
      text: string;
      attachmentIds: string[];
      resume?: boolean;
      webSearch?: boolean;
      /** Selected host interface language, used when the user’s language is unclear. */
      locale?: string;
    },
    signal: AbortSignal,
  ): AsyncIterable<AgentEvent>;
  decide(input: {
    conversationId: string;
    actionId: string;
    approve: boolean;
  }): Promise<AgentConversation>;
  attach(conversationId: string, file: File): Promise<AgentAttachment>;
  attachment(conversationId: string, id: string): Promise<Blob>;
  download?(conversationId: string, messageId: string): Promise<{ url: string; name: string }>;
}
export type AgentErrorCode =
  | "NOT_CONFIGURED"
  | "INVALID"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "BUSY"
  | "PENDING"
  | "STALE"
  | "UNRESOLVED"
  | "LIMIT"
  | "STORAGE"
  | "RUNTIME";
export class AgentsError extends Error {
  code: AgentErrorCode;
  constructor(code: AgentErrorCode) {
    super(code);
    this.code = code;
  }
}

/** Result navigation stays within the host application. */
export function safeAgentResultHref(value: unknown): string | undefined {
  return typeof value === "string" &&
    value.length <= 2000 &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !/[\\\s]/.test(value)
    ? value
    : undefined;
}
