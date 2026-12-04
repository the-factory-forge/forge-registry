"use client";
import { Dialog } from "@base-ui/react/dialog";
import { Tabs } from "@base-ui/react/tabs";
import { Toast } from "@base-ui/react/toast";
import { Questionnaire } from "@shadcn/react/questionnaire";
import {
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  GlobeIcon,
  LinkIcon,
  PanelLeftIcon,
  PaperclipIcon,
  PlusIcon,
  RefreshCwIcon,
  SendHorizontalIcon,
  SettingsIcon,
  SquareIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type MouseEventHandler,
  type SetStateAction,
} from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { Button, IconButton, buttonStyles } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
} from "@/components/dropdown-menu";
import { IconTooltip } from "@/components/icon-tooltip";
import { ImageCropDialog, type ImageCropLabels } from "@/components/image-crop";
import { Link } from "@/components/link";
import { useLoadingActivity, LoadingBadge, LoadingSkeleton } from "@/components/loading-indicator";
import { NativeSelect } from "@/components/native-select";
import { agentsLabels, type AgentsLabels } from "@/components/plugins/agents/labels";
import type {
  AgentAction,
  AgentAttachment,
  AgentConversation,
  AgentConversationSummary,
  AgentOperation,
  AgentErrorCode,
  AgentModelOption,
  AgentModelProvider,
  AgentModelSettings,
  AgentsClient,
  AgentsSettingsClient,
} from "@/components/plugins/agents/types";
import { safeAgentResultHref } from "@/components/plugins/agents/types";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";
import { pluginIcons } from "@/components/utils/plugin-icons";

export type * from "@/components/plugins/agents/types";
export { AgentsError } from "@/components/plugins/agents/types";
export { agentsLabels, type AgentsLabels } from "@/components/plugins/agents/labels";

const outline = cn(buttonStyles("outline"), "py-2");
const field =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm";
const bubble =
  "min-w-0 max-w-[min(90%,65ch)] rounded-xl rounded-tl-sm border border-border bg-card px-4 py-3 text-card-foreground";

export interface AgentsPageProps {
  client: AgentsClient;
  /** The host can keep this page mounted during navigation without leaving dialogs open. */
  active?: boolean;
  /** Host-owned generation can outlive the currently displayed conversation. */
  generation?: {
    conversationId: string;
    text: string;
    running: boolean;
    error?: AgentErrorCode;
    stop(): void;
  };
  /** Reload after an external action while retaining unsent drafts. */
  refreshVersion?: number;
  /** Supply only for website administrators; the host must also authorize server requests. */
  settings?: AgentsSettingsClient;
  /** Optional host-owned assistant connection controls; the host authorizes their transport. */
  connectionSettings?: React.ReactNode;
  operationId: string | null;
  conversationId: string | null;
  onSelectionChange: (selection: {
    operationId: string | null;
    conversationId: string | null;
  }) => void;
  labels?: Partial<AgentsLabels>;
  /** Render the installed Drive picker with a callback for the selected private file. */
  drivePicker?: React.ComponentType<{ onPick: (file: File) => void }>;
  cropLabels?: Partial<ImageCropLabels>;
  className?: string;
}
export function AgentsPage(props: AgentsPageProps) {
  const [focusAfterDelete, setFocusAfterDelete] = useState(false);
  const [focusOperation, setFocusOperation] = useState<string | null>(null);
  const [identity, setIdentity] = useState({
    client: props.client,
    settings: props.settings,
    version: 0,
  });
  const [drafts, setDrafts] = useState<AgentDrafts>({});
  const [operations, setOperations] = useState<AgentOperation[]>([]);
  const [history, setHistory] = useState<AgentConversationSummary[]>([]);
  if (identity.client !== props.client || identity.settings !== props.settings) {
    setIdentity({ client: props.client, settings: props.settings, version: identity.version + 1 });
    setDrafts({});
    setOperations([]);
    setHistory([]);
  }
  return (
    <ActionToastProvider closeLabel={props.labels?.close}>
      <AgentsContent
        key={`${identity.version}:${props.operationId}:${props.conversationId}`}
        {...props}
        drafts={drafts}
        setDrafts={setDrafts}
        operations={operations}
        setOperations={setOperations}
        history={history}
        setHistory={setHistory}
        focusOperation={focusOperation}
        setFocusOperation={setFocusOperation}
        focusAfterDelete={focusAfterDelete}
        setFocusAfterDelete={setFocusAfterDelete}
      />
    </ActionToastProvider>
  );
}
type AgentDrafts = Record<
  string,
  {
    text: string;
    attachments: AgentAttachment[];
    webSearch?: boolean;
    requestId?: string;
    queued?: "send" | File;
  }
>;
function MenuChoice({ title, description }: { title: string; description: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-x-3 sm:flex-row sm:flex-wrap sm:items-baseline">
      <span className="font-medium">{title}</span>
      <span className="text-muted-foreground">{description}</span>
    </span>
  );
}
function OperationIcon({ id }: { id: string }) {
  const Icon = Object.hasOwn(pluginIcons, id)
    ? pluginIcons[id as keyof typeof pluginIcons]
    : pluginIcons.agents;
  return <Icon className="size-4 shrink-0" aria-hidden="true" />;
}
export function AgentConversationRow({
  title,
  operationId,
  operationLabel,
  current,
  deleteLabel,
  deleteDisabled,
  onSelect,
  onDelete,
}: {
  title: string;
  operationId: string;
  operationLabel?: string;
  current: boolean;
  deleteLabel: string;
  deleteDisabled?: boolean;
  onSelect: () => void;
  onDelete?: MouseEventHandler<HTMLButtonElement>;
}) {
  const descriptionId = `factory-agent-conversation-description-${useId()}`;

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-1 rounded-md border p-1 focus-within:border-primary hover:border-primary",
        current ? "border-primary/25" : "border-transparent",
      )}
    >
      <Button
        variant="secondary"
        aria-label={title}
        aria-describedby={operationLabel ? descriptionId : undefined}
        aria-current={current ? "page" : undefined}
        className="min-w-0 flex-1 justify-start px-2 py-1.5 text-start focus-visible:ring-inset aria-[current=page]:font-semibold"
        onClick={onSelect}
      >
        <OperationIcon id={operationId} />
        <span className="min-w-0">
          <span className="block truncate">{title}</span>
          {operationLabel && (
            <span
              id={descriptionId}
              className="block truncate text-xs font-normal text-muted-foreground"
            >
              {operationLabel}
            </span>
          )}
        </span>
      </Button>
      <IconTooltip label={deleteLabel}>
        <Button
          variant="destructive"
          size="icon"
          aria-label={`${deleteLabel}: ${title}`}
          disabled={deleteDisabled}
          onClick={onDelete}
        >
          <Trash2Icon aria-hidden="true" />
        </Button>
      </IconTooltip>
    </div>
  );
}
async function listHistory(client: AgentsClient, operations: AgentOperation[]) {
  return (await Promise.all(operations.map((operation) => client.list(operation.id))))
    .flat()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id));
}
function failure(error: unknown, labels: AgentsLabels) {
  const code = error && typeof error === "object" && "code" in error ? error.code : null;
  if (["FORBIDDEN", "NOT_FOUND"].includes(String(code))) return labels.unavailable;
  if (code === "BUSY") return labels.busy;
  if (code === "PENDING") return labels.pendingError;
  if (code === "UNRESOLVED") return labels.unresolved;
  if (code === "LIMIT") return labels.limit;
  if (code === "INVALID") return labels.invalid;
  if (code === "STORAGE") return labels.storage;
  if (code === "NOT_CONFIGURED") return labels.modelNotConfigured;
  return labels.error;
}

function settingsFailure(error: unknown, fallback: string, notConfigured: string) {
  return error && typeof error === "object" && "code" in error && error.code === "NOT_CONFIGURED"
    ? notConfigured
    : fallback;
}

function ModelSettings({
  client,
  labels,
  connectionSettings,
}: {
  client?: AgentsSettingsClient;
  labels: AgentsLabels;
  connectionSettings?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const restrictionId = `factory-agent-model-restriction-${useId()}`;
  const { add } = Toast.useToastManager();
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(open) => {
        if (!busy) setOpen(open);
      }}
    >
      <Dialog.Trigger className={cn(outline, "ms-auto")}>
        <SettingsIcon className="size-4 shrink-0" aria-hidden="true" />
        {labels.settings}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-dark/50" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-lg border border-border bg-popover p-6 text-popover-foreground">
          <div className="mb-4 flex items-start justify-between gap-3">
            <Dialog.Title className="text-lg font-semibold">
              {connectionSettings ? labels.settings : labels.modelSettings}
            </Dialog.Title>
            <DialogCloseButton label={labels.close} disabled={busy} />
          </div>
          {connectionSettings ? (
            <Tabs.Root defaultValue="connection" className="space-y-5">
              <Tabs.List aria-label={labels.settings} className="flex gap-4 border-b border-border">
                <Tabs.Tab
                  value="connection"
                  disabled={busy}
                  className={cn(
                    buttonStyles("plain"),
                    "min-h-10 border-b-2 border-transparent px-1 text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring data-active:border-primary data-active:text-foreground",
                  )}
                >
                  {labels.externalAssistant}
                </Tabs.Tab>
                <Tabs.Tab
                  value="model"
                  disabled={!client}
                  aria-describedby={!client ? restrictionId : undefined}
                  onClickCapture={() => {
                    // Explain the restriction before Base UI suppresses the disabled tab's click.
                    if (!client)
                      add({
                        title: labels.modelSettingsRestricted,
                        type: "info",
                        data: { closeLabel: labels.close },
                      });
                  }}
                  className={cn(
                    buttonStyles("plain"),
                    "min-h-10 border-b-2 border-transparent px-1 text-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 data-active:border-primary data-active:text-foreground",
                  )}
                >
                  {labels.modelSettings}
                </Tabs.Tab>
              </Tabs.List>
              {!client && (
                <p id={restrictionId} className="text-sm text-muted-foreground">
                  {labels.modelSettingsRestricted}
                </p>
              )}
              <Tabs.Panel value="connection">{connectionSettings}</Tabs.Panel>
              {client && (
                <Tabs.Panel value="model">
                  <p className="mb-6 text-sm text-muted-foreground">{labels.settingsDescription}</p>
                  {open && <ModelSettingsForm client={client} labels={labels} setBusy={setBusy} />}
                </Tabs.Panel>
              )}
            </Tabs.Root>
          ) : (
            <>
              <Dialog.Description className="mb-6 text-sm leading-6 text-muted-foreground">
                {labels.settingsDescription}
              </Dialog.Description>
              {open && client && (
                <ModelSettingsForm client={client} labels={labels} setBusy={setBusy} />
              )}
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ModelSettingsForm({
  client,
  labels,
  setBusy,
}: {
  client: AgentsSettingsClient;
  labels: AgentsLabels;
  setBusy: (busy: boolean) => void;
}) {
  const id = `factory-agent-settings-${useId()}`;
  const [saved, setSaved] = useState<AgentModelSettings | null>(null);
  const [provider, setProvider] = useState<AgentModelProvider>("openai");
  const [model, setModel] = useState("");
  const [models, setModels] = useState<AgentModelOption[]>([]);
  const [token, setToken] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const notify = useActionToast();
  useLoadingActivity(loading || pending);
  const [disconnecting, setDisconnecting] = useState(false);
  const active = useRef(true);
  const locked = useRef(false);
  const keepToken = saved?.provider === provider;
  const keyHelp = keepToken ? labels.savedKey : labels.keyHelp;
  useEffect(() => {
    active.current = true;
    let disposed = false;
    void client
      .get()
      .then((value) => {
        if (disposed) return;
        setSaved(value);
        if (value) {
          setProvider(value.provider);
          setModel(value.model);
          setModels([{ id: value.model, label: value.model }]);
        }
      })
      .catch((error: unknown) => {
        if (!disposed)
          setError(settingsFailure(error, labels.settingsLoadError, labels.settingsNotConfigured));
      })
      .finally(() => {
        if (!disposed) setLoading(false);
      });
    return () => {
      disposed = true;
      active.current = false;
      setBusy(false);
    };
  }, [client, labels.settingsLoadError, labels.settingsNotConfigured, setBusy]);
  async function run(action: () => Promise<() => void>, blockDismissal = true) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setBusy(blockDismissal);
    setError("");
    try {
      const update = await action();
      if (active.current) update();
    } catch (error: unknown) {
      if (active.current)
        setError(settingsFailure(error, labels.settingsError, labels.settingsNotConfigured));
    } finally {
      locked.current = false;
      if (active.current) {
        setPending(false);
        setBusy(false);
      }
    }
  }
  const credentials = { provider, ...(token.trim() ? { token: token.trim() } : {}) };
  return (
    <form
      onKeyDownCapture={submitFormOnShortcut}
      method="post"
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await client.save({ ...credentials, model });
          return () => {
            setSaved({ provider, model });
            setToken("");
            setVisible(false);
            notify(labels.settingsSaved);
          };
        });
      }}
    >
      <fieldset disabled={loading || pending} className="space-y-4">
        <div className="space-y-1">
          <label htmlFor={`${id}-provider`} className="text-sm font-medium">
            {labels.provider}
          </label>
          <NativeSelect
            id={`${id}-provider`}
            value={provider}
            className={field}
            onChange={(event) => {
              setProvider(event.target.value as AgentModelProvider);
              setToken("");
              setVisible(false);
              setModel("");
              setModels([]);
              setError("");
              setDisconnecting(false);
            }}
          >
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="deepseek">DeepSeek</option>
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-token`} className="text-sm font-medium">
            {labels.apiKey}
          </label>
          <div className="relative">
            <input
              id={`${id}-token`}
              name="token"
              type={visible ? "text" : "password"}
              autoComplete="new-password"
              spellCheck={false}
              maxLength={4096}
              required={!keepToken}
              className={cn(field, "pe-12")}
              value={token}
              aria-describedby={keyHelp ? `${id}-key-help` : undefined}
              onChange={(event) => {
                setToken(event.target.value);
                setModels([]);
                setModel("");
                setError("");
              }}
            />
            <IconButton
              variant="secondary"
              className={"absolute inset-y-0 end-0 py-2"}
              label={visible ? labels.hideKey : labels.showKey}
              aria-pressed={visible}
              aria-controls={`${id}-token`}
              onClick={() => setVisible(!visible)}
            >
              {visible ? (
                <EyeOffIcon className="size-4" aria-hidden="true" />
              ) : (
                <EyeIcon className="size-4" aria-hidden="true" />
              )}
            </IconButton>
          </div>
          {keyHelp && (
            <p id={`${id}-key-help`} className="min-h-10 text-xs leading-5 text-muted-foreground">
              {keyHelp}
            </p>
          )}
        </div>
        <Button
          className="py-2"
          disabled={!token.trim() && !keepToken}
          onClick={() =>
            void run(async () => {
              const choices = await client.models(credentials);
              return () => {
                setModels(choices);
                setModel(choices.some((choice) => choice.id === model) ? model : "");
                if (!choices.length) setError(labels.noModels);
              };
            }, false)
          }
        >
          {labels.loadModels}
        </Button>
        <div className="space-y-1">
          <label htmlFor={`${id}-model`} className="text-sm font-medium">
            {labels.model}
          </label>
          <NativeSelect
            id={`${id}-model`}
            className={field}
            value={model}
            required
            disabled={!models.length}
            onChange={(event) => {
              setModel(event.target.value);
            }}
          >
            <option value="">{labels.chooseModel}</option>
            {models.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.label}
              </option>
            ))}
          </NativeSelect>
          <div className="min-h-20 pt-1">
            {loading ? (
              <LoadingBadge label={labels.loading} />
            ) : error ? (
              <ErrorBadge>{error}</ErrorBadge>
            ) : (
              <p className="text-xs leading-5 text-muted-foreground">{labels.modelHelp}</p>
            )}
          </div>
        </div>
        {disconnecting && <p className="text-sm">{labels.disconnectDescription}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          {saved && (
            <Button
              variant="destructive"
              className="py-2"
              onClick={() => {
                if (!disconnecting) {
                  setDisconnecting(true);
                  return;
                }
                void run(async () => {
                  await client.remove();
                  return () => {
                    setSaved(null);
                    setToken("");
                    setVisible(false);
                    setModels([]);
                    setModel("");
                    setDisconnecting(false);
                    notify(labels.disconnected);
                  };
                });
              }}
            >
              {disconnecting ? labels.confirmDisconnect : labels.disconnect}
            </Button>
          )}
          {disconnecting ? (
            <Button onClick={() => setDisconnecting(false)}>{labels.cancel}</Button>
          ) : (
            <Button
              variant="primary"
              type="submit"
              disabled={!model || (!token.trim() && !keepToken)}
            >
              {labels.save}
            </Button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
function AttachmentView({
  client,
  conversationId,
  attachment,
  labels,
}: {
  client: AgentsClient;
  conversationId: string;
  attachment: AgentAttachment;
  labels: AgentsLabels;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let disposed = false;
    let objectURL: string | null = null;
    client
      .attachment(conversationId, attachment.id)
      .then((blob) => {
        if (disposed) return;
        objectURL = URL.createObjectURL(blob);
        setUrl(objectURL);
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      if (objectURL) URL.revokeObjectURL(objectURL);
    };
  }, [client, conversationId, attachment.id]);
  return (
    <div className="max-w-56 space-y-1 break-words">
      {url && /^image\/(jpeg|png|webp)$/.test(attachment.contentType) && (
        <img
          src={url}
          alt={attachment.name}
          className="max-h-40 max-w-full rounded-md object-contain"
        />
      )}
      {url ? (
        <a
          href={url}
          download={attachment.name}
          className="text-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
        >
          {attachment.name}
        </a>
      ) : failed ? (
        <ErrorBadge>{labels.fileUnavailable}</ErrorBadge>
      ) : (
        <span className="text-sm text-muted-foreground">{attachment.name}</span>
      )}
    </div>
  );
}
export function AgentActionReview({
  action,
  disabled,
  decide,
  labels,
  children,
  renderAttachment,
}: {
  action: AgentAction;
  disabled: boolean;
  decide: (approve: boolean) => void;
  labels: AgentsLabels;
  children?: React.ReactNode;
  renderAttachment?: (file: AgentAttachment) => React.ReactNode;
}) {
  const resultHref =
    action.status === "succeeded" ? safeAgentResultHref(action.resultHref) : undefined;
  return (
    <section
      aria-label={action.preview.title}
      className="my-4 space-y-4 rounded-lg border border-border bg-card p-4 text-card-foreground"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold break-words">{action.preview.title}</h3>
          <p className="text-sm break-words text-muted-foreground">{action.preview.target}</p>
        </div>
        {action.status === "unresolved" || action.status === "stale" ? (
          <ErrorBadge polite>{labels[action.status]}</ErrorBadge>
        ) : action.status === "executing" ? (
          <LoadingBadge label={labels.executing} />
        ) : (
          <output className="max-w-prose text-sm text-muted-foreground">
            {labels[action.status]}
          </output>
        )}
      </div>
      <dl className="space-y-3">
        {action.preview.changes.map((change, index) => (
          <div key={index} className="min-w-0">
            <dt className="text-sm font-medium break-words">{change.label}</dt>
            <dd className="mt-1 grid gap-2 text-sm sm:grid-cols-2">
              {change.before !== undefined && (
                <div className="min-w-0">
                  <span className="text-xs text-muted-foreground">{labels.before}</span>
                  <p className="break-words whitespace-pre-wrap">{change.before}</p>
                </div>
              )}
              <div className="min-w-0">
                <span className="text-xs text-muted-foreground">{labels.after}</span>
                <p className="break-words whitespace-pre-wrap">{change.after}</p>
              </div>
            </dd>
          </div>
        ))}
      </dl>
      {!!action.preview.attachments?.length && (
        <ul aria-label={labels.attachments} className="space-y-2 text-sm">
          {action.preview.attachments.map((file) => (
            <li key={file.id} className="break-words">
              {renderAttachment ? renderAttachment(file) : <span>{file.name}</span>}
              <p className="text-xs text-muted-foreground">
                {new Intl.NumberFormat(undefined, { style: "unit", unit: "byte" }).format(
                  file.size,
                )}
                {" · "}
                {file.contentType}
              </p>
            </li>
          ))}
        </ul>
      )}
      {children}
      {!!action.preview.effects.length && (
        <div>
          <h4 className="text-sm font-medium">{labels.effects}</h4>
          <ul className="mt-1 list-disc space-y-1 ps-5 text-sm text-muted-foreground">
            {action.preview.effects.map((effect) => (
              <li key={effect}>{effect}</li>
            ))}
          </ul>
        </div>
      )}
      {action.status === "pending" && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            className="py-2"
            disabled={disabled}
            onClick={() => decide(true)}
          >
            {labels.approve}
          </Button>
          <Button className="py-2" disabled={disabled} onClick={() => decide(false)}>
            {labels.reject}
          </Button>
        </div>
      )}
      {(action.result || resultHref) && (
        <div className="flex items-start gap-2">
          {action.result && (
            <details className="min-w-0 flex-1">
              <summary className="cursor-pointer text-sm focus-visible:outline-2 focus-visible:outline-ring">
                {labels.result}
              </summary>
              <pre className="mt-2 max-h-64 overflow-auto text-xs break-all whitespace-pre-wrap">
                {action.result}
              </pre>
            </details>
          )}
          {resultHref && (
            <IconTooltip label={labels.openRecord}>
              <Link href={resultHref} className={outline} aria-label={labels.openRecord}>
                <LinkIcon className="size-4" aria-hidden="true" />
              </Link>
            </IconTooltip>
          )}
        </div>
      )}
    </section>
  );
}
function AgentsContent({
  client,
  active = true,
  generation: externalGeneration,
  refreshVersion,
  settings,
  connectionSettings,
  operationId,
  conversationId,
  onSelectionChange,
  labels: overrides,
  cropLabels,
  drivePicker: DrivePicker,
  className,
  drafts,
  setDrafts,
  operations,
  setOperations,
  history,
  setHistory,
  focusOperation,
  setFocusOperation,
  focusAfterDelete,
  setFocusAfterDelete,
}: AgentsPageProps & {
  drafts: AgentDrafts;
  setDrafts: Dispatch<SetStateAction<AgentDrafts>>;
  operations: AgentOperation[];
  setOperations: Dispatch<SetStateAction<AgentOperation[]>>;
  history: AgentConversationSummary[];
  setHistory: Dispatch<SetStateAction<AgentConversationSummary[]>>;
  focusOperation: string | null;
  setFocusOperation: Dispatch<SetStateAction<string | null>>;
  focusAfterDelete: boolean;
  setFocusAfterDelete: Dispatch<SetStateAction<boolean>>;
}) {
  const labels = { ...agentsLabels, ...overrides };
  const notify = useActionToast();
  const uid = `factory-agents-${useId()}`;
  const addTrigger = useRef<HTMLButtonElement>(null);
  const [driveOpen, setDriveOpen] = useState(false);
  const focusMessage = useRef(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [today] = useState(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  });
  const [conversation, setConversation] = useState<AgentConversation | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState<unknown>(null);
  const reply =
    externalGeneration?.conversationId === conversationId ? externalGeneration : undefined;
  const errorText =
    error ||
    (loadError ? failure(loadError, labels) : "") ||
    (reply?.error ? failure({ code: reply.error }, labels) : "");
  const [localStreaming, setStreaming] = useState(false);
  const [localStream, setStream] = useState("");
  const streaming = localStreaming || !!reply?.running;
  const stream = reply?.running ? reply.text : localStream;
  const [revision, setRevision] = useState(0);
  const [deleting, setDeleting] = useState<AgentConversationSummary | null>(null);
  const deleteTrigger = useRef<HTMLButtonElement | null>(null);
  const composer = useRef<HTMLTextAreaElement | null>(null);
  const selectedOperationInput = useRef<HTMLInputElement>(null);
  const [crop, setCrop] = useState<File | null>(null);
  const [attachmentOption, setAttachmentOption] = useState("0");
  const [failedFile, setFailedFile] = useState<File | null>(null);
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) {
      setCrop(null);
      setDriveOpen(false);
      setDeleting(null);
    }
  }
  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const pending = useRef(false);
  const picker = useRef<HTMLInputElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const followTranscript = useRef(true);
  const key = conversationId ?? operationId ?? "";
  const draft: AgentDrafts[string] = drafts[key] ?? { text: "", attachments: [] };
  const operation = operations.find((operation) => operation.id === operationId);
  const started = !!conversation?.messages.length;
  const blocked = busy || loading || !!conversation?.running || streaming;
  const waiting = conversation?.actions.some(
    (action) => action.status === "pending" || action.status === "unresolved",
  );
  const webSearch = !!operation?.supportsWebSearch && !!draft.webSearch;
  const canSend = !!draft.text.trim() || (!webSearch && draft.attachments.length > 0);
  const filesFull = draft.attachments.length >= 10;
  const imageCrop = operation?.attachmentOptions?.[Number(attachmentOption)]?.crop;
  const updateDraft = (value: Partial<typeof draft>) =>
    setDrafts((current) => ({
      ...current,
      [key]: { ...(current[key] ?? { text: "", attachments: [] }), requestId: undefined, ...value },
    }));
  useLoadingActivity(loading);
  // A URL selection remounts the chat, so restore focus for keyboard navigation.
  useLayoutEffect(() => {
    const input = selectedOperationInput.current;
    if (input && focusOperation === operationId) {
      setFocusOperation(null);
      if (input.ownerDocument.activeElement === input.ownerDocument.body) {
        input.focus({ preventScroll: true });
      }
    }
  }, [loading, operationId, focusOperation, setFocusOperation]);
  useEffect(() => {
    if (!loading && !conversationId && focusAfterDelete) {
      composer.current?.focus();
      setFocusAfterDelete(false);
    }
  }, [loading, conversationId, focusAfterDelete, setFocusAfterDelete]);
  useEffect(() => {
    const request = ++generation.current;
    const availableOperations = client.operations();
    Promise.all([
      availableOperations,
      availableOperations.then((operations) => listHistory(client, operations)),
      conversationId ? client.get(conversationId) : Promise.resolve(null),
    ])
      .then(([ops, chats, chat]) => {
        if (request !== generation.current) return;
        setOperations(ops);
        setHistory(chats);
        if (
          (operationId && !ops.some((operation) => operation.id === operationId)) ||
          (chat && chat.operationId !== operationId)
        ) {
          setLoadError({ code: "NOT_FOUND" });
          return;
        }
        setConversation(chat);
      })
      .catch((error) => {
        if (request === generation.current) setLoadError(error);
      })
      .finally(() => {
        if (request === generation.current) setLoading(false);
      });
    const abort = () => controller.current?.abort();
    return () => {
      generation.current = request + 1;
      abort();
    };
  }, [client, operationId, conversationId, revision, refreshVersion, setOperations, setHistory]);
  useLayoutEffect(() => {
    const element = transcript.current;
    if (element && followTranscript.current) element.scrollTop = element.scrollHeight;
  }, [busy, conversation, historyOpen, stream]);
  const current = (request: number) => request === generation.current;
  async function refreshChat(request: number) {
    if (!conversationId) return;
    const [chat, chats] = await Promise.all([
      client.get(conversationId),
      listHistory(client, operations),
    ]);
    if (current(request)) {
      setConversation(chat);
      setHistory(chats);
    }
  }
  async function run(action: (request: number) => Promise<void>) {
    if (pending.current) return;
    const request = generation.current;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await action(request);
    } catch (error) {
      if (current(request)) setError(failure(error, labels));
    } finally {
      if (current(request)) {
        pending.current = false;
        setBusy(false);
      }
    }
  }
  async function createConversation(request: number, queued: "send" | File) {
    if (!operation) return;
    const chat = await client.create(operation.id);
    if (!current(request)) return;
    setDrafts((drafts) => {
      const next = {
        ...drafts,
        [chat.id]: { ...(drafts[key] ?? { text: "", attachments: [] }), queued },
      };
      if (key !== chat.id) delete next[key];
      return next;
    });
    onSelectionChange({ operationId, conversationId: chat.id });
  }
  async function send(resume = false) {
    if (externalGeneration?.running) return;
    if (blocked || waiting || (!resume && !canSend)) return;
    if (!conversationId) {
      if (operation && !resume) await run((request) => createConversation(request, "send"));
      return;
    }
    await run(async (request) => {
      followTranscript.current = true;
      const abort = new AbortController();
      controller.current = abort;
      setStreaming(true);
      setStream("");
      const submitted = { ...draft, attachments: [...draft.attachments] };
      const requestId = (!resume && submitted.requestId) || crypto.randomUUID();
      if (!resume) updateDraft({ requestId, queued: undefined });
      try {
        for await (const event of client.send(
          {
            conversationId,
            requestId,
            text: resume ? "" : submitted.text,
            attachmentIds: resume ? [] : submitted.attachments.map((file) => file.id),
            ...(webSearch && !resume && { webSearch: true }),
            resume,
          },
          abort.signal,
        )) {
          if (!current(request)) return;
          if (event.type === "text") setStream((text) => text + event.text);
          else {
            setConversation(event.conversation);
            if (!resume) updateDraft({ text: "", attachments: [], webSearch: false });
          }
        }
      } finally {
        if (current(request)) {
          await refreshChat(request);
          setStream("");
          setStreaming(false);
        }
      }
    });
  }
  async function upload(file: File, propagate = false) {
    if (!conversationId && !operation) return;
    let uploadError: unknown;
    await run(async (request) => {
      try {
        if (!conversationId) {
          await createConversation(request, file);
          return;
        }
        updateDraft({ queued: undefined, requestId: draft.requestId });
        const attachment = await client.attach(conversationId, file);
        if (current(request)) {
          updateDraft({ attachments: [...draft.attachments, attachment] });
          setFailedFile(null);
          setCrop(null);
        }
      } catch (error) {
        uploadError = error;
        if (current(request)) setFailedFile(file);
        throw error;
      }
    });
    if (propagate && uploadError) throw uploadError;
  }
  function selectFile(file: File) {
    if (!operation || blocked || waiting || filesFull) return;
    if (file.type.startsWith("image/") && imageCrop) setCrop(file);
    else void upload(file);
  }
  // URL selection remounts the chat; consume the submitted draft after it loads.
  useEffect(() => {
    if (loading || !conversation || !draft.queued) return;
    let disposed = false;
    void Promise.resolve().then(() => {
      if (disposed) return;
      if (draft.queued === "send") void send();
      else if (draft.queued) void upload(draft.queued);
    });
    return () => {
      disposed = true;
    };
  });
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const historyGroup = (updatedAt: string) => {
    const date = new Date(updatedAt);
    return date >= today ? labels.today : date >= yesterday ? labels.yesterday : labels.earlier;
  };
  return (
    <section
      className={cn(
        "flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background text-foreground",
        className,
      )}
      aria-label={labels.title}
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border pb-4 [@media(max-height:600px)]:pb-2">
        <h1 className="text-2xl font-semibold">{labels.title}</h1>
        <Button
          variant={historyOpen ? "primary" : "outline"}
          className="py-2 md:hidden"
          aria-expanded={historyOpen}
          aria-controls={`${uid}-history`}
          onClick={() => setHistoryOpen((open) => !open)}
        >
          <PanelLeftIcon aria-hidden="true" className="size-4 shrink-0" />
          {labels.conversations}
        </Button>
        {active && (settings || connectionSettings) && (
          <ModelSettings
            client={settings}
            labels={labels}
            connectionSettings={connectionSettings}
          />
        )}
      </header>
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] md:grid-cols-[15rem_minmax(0,1fr)]">
        <nav
          id={`${uid}-history`}
          aria-label={labels.conversations}
          className={cn(
            "min-h-0 min-w-0 flex-col gap-3 border-b border-border bg-muted/40 p-3 md:flex md:border-e md:border-b-0",
            historyOpen ? "flex" : "hidden",
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{labels.conversations}</h2>
            <IconButton
              label={labels.refresh}
              disabled={busy || loading}
              onClick={() => {
                setLoading(true);
                setLoadError(null);
                setError("");
                setRevision((value) => value + 1);
              }}
            >
              <RefreshCwIcon aria-hidden="true" className="size-4" />
            </IconButton>
          </div>
          <Button
            className={"w-full shrink-0 py-2"}
            aria-label={
              overrides?.newConversation ?? overrides?.conversation ?? agentsLabels.newConversation
            }
            disabled={
              !conversationId || busy || loading || (!!conversation?.running && !reply?.running)
            }
            onClick={() => {
              setError("");
              setFailedFile(null);
              setCrop(null);
              onSelectionChange({ operationId, conversationId: null });
            }}
          >
            <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
            {overrides?.newConversation ?? overrides?.conversation ?? agentsLabels.newConversation}
          </Button>
          {!history.length && !loading && (
            <p className="text-sm text-muted-foreground">{labels.emptyHistory}</p>
          )}
          <ul className="min-h-0 flex-1 space-y-1 overflow-auto overscroll-contain">
            {history.map((chat, index) => (
              <li key={chat.id} className="min-w-0">
                {(index === 0 ||
                  historyGroup(chat.updatedAt) !== historyGroup(history[index - 1]!.updatedAt)) && (
                  <h3 className="mt-5 mb-2 px-3 text-xs font-medium text-muted-foreground">
                    {historyGroup(chat.updatedAt)}
                  </h3>
                )}
                <AgentConversationRow
                  title={chat.title || labels.untitled}
                  operationId={chat.operationId}
                  operationLabel={
                    operations.find((operation) => operation.id === chat.operationId)?.label
                  }
                  current={chat.id === conversationId}
                  deleteLabel={labels.deleteConversation}
                  deleteDisabled={
                    blocked ||
                    (!!externalGeneration?.running && externalGeneration.conversationId === chat.id)
                  }
                  onSelect={() => {
                    setHistoryOpen(false);
                    onSelectionChange({
                      operationId: chat.operationId,
                      conversationId: chat.id,
                    });
                  }}
                  onDelete={(event) => {
                    deleteTrigger.current = event.currentTarget;
                    setError("");
                    setLoadError(null);
                    setDeleting(chat);
                  }}
                />
              </li>
            ))}
          </ul>
        </nav>
        <div
          className={cn(
            "min-h-0 min-w-0 flex-col bg-muted/15 px-3 md:flex md:px-6",
            historyOpen ? "hidden" : "flex",
          )}
        >
          {errorText && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <ErrorBadge>{errorText}</ErrorBadge>
              <IconButton
                label={labels.refresh}
                disabled={busy}
                onClick={() => {
                  setLoading(true);
                  setLoadError(null);
                  setError("");
                  setRevision((value) => value + 1);
                }}
              >
                <RefreshCwIcon aria-hidden="true" />
              </IconButton>
            </div>
          )}
          <div
            ref={transcript}
            role="log"
            onScroll={({ currentTarget: log }) => {
              followTranscript.current = log.scrollHeight - log.scrollTop - log.clientHeight < 160;
            }}
            aria-label={labels.message}
            aria-live="polite"
            aria-relevant="additions"
            className={cn(
              "min-h-0 flex-1 space-y-6 overflow-auto overscroll-contain py-6 [overflow-wrap:anywhere] [@media(max-height:600px)]:py-2",
              started && "[&>*]:mx-auto [&>*]:w-full [&>*]:max-w-5xl",
            )}
          >
            {loading ? (
              <div className="space-y-3">
                <LoadingBadge label={labels.loading} />
                <LoadingSkeleton className="h-20 w-3/4" />
                <LoadingSkeleton className="h-20 w-3/4" />
              </div>
            ) : !started ? (
              operations.length ? (
                <Questionnaire.Root
                  defaultItem="operation"
                  onSubmit={(event) => event.preventDefault()}
                >
                  <Questionnaire.Item name="operation" className="min-w-0 space-y-4">
                    <Questionnaire.Title className="text-2xl font-semibold">
                      <h2>{labels.emptyChat}</h2>
                    </Questionnaire.Title>
                    <Questionnaire.Description
                      id={`${uid}-operation-help`}
                      className="text-sm text-muted-foreground"
                    >
                      {labels.chooseFirst}
                    </Questionnaire.Description>
                    <Questionnaire.Choices className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {operations.map((op, index) => {
                        const titleId = `${uid}-operation-${index}-title`;
                        const descriptionId = `${uid}-operation-${index}-description`;
                        return (
                          <Questionnaire.Choice
                            key={op.id}
                            value={op.id}
                            checked={op.id === operationId}
                            disabled={blocked}
                            className="group relative flex min-h-11 min-w-0 cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3 text-start text-card-foreground transition-colors hover:border-primary/50 hover:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring data-checked:border-primary data-checked:bg-primary/10 data-checked:hover:bg-primary/15 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-disabled:hover:border-border data-disabled:hover:bg-card data-checked:data-disabled:hover:border-primary data-checked:data-disabled:hover:bg-primary/10"
                            onChange={(event) => {
                              if (event.currentTarget.matches(":focus-visible")) {
                                setFocusOperation(op.id);
                              }
                              onSelectionChange({ operationId: op.id, conversationId: null });
                            }}
                          >
                            <Questionnaire.ChoiceInput
                              aria-labelledby={titleId}
                              aria-describedby={descriptionId}
                              className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                              ref={op.id === operationId ? selectedOperationInput : undefined}
                            />
                            <span
                              aria-hidden="true"
                              className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-muted-foreground group-data-checked:border-primary"
                            >
                              <span className="hidden size-2 rounded-full bg-primary group-data-checked:block" />
                            </span>
                            <Questionnaire.ChoiceLabel className="flex min-w-0 flex-col gap-1 text-sm leading-snug">
                              <span id={titleId} className="flex items-center gap-2 font-medium">
                                <OperationIcon id={op.id} />
                                {op.label}
                              </span>
                              <span id={descriptionId} className="text-muted-foreground">
                                {op.description}
                              </span>
                            </Questionnaire.ChoiceLabel>
                          </Questionnaire.Choice>
                        );
                      })}
                    </Questionnaire.Choices>
                  </Questionnaire.Item>
                </Questionnaire.Root>
              ) : (
                <div className="space-y-4">
                  <h2 className="text-2xl font-semibold">{labels.emptyChat}</h2>
                  <p className="text-sm text-muted-foreground">{labels.noOperations}</p>
                </div>
              )
            ) : null}
            {conversation?.messages.map((entry) => (
              <Fragment key={entry.id}>
                <article
                  data-role={entry.role}
                  className={cn(
                    "flex min-w-0 flex-col gap-2",
                    entry.role === "user" ? "items-end" : "items-start",
                  )}
                >
                  <h2 className="text-xs font-medium text-muted-foreground">
                    {entry.role === "user"
                      ? labels.you
                      : entry.role === "assistant"
                        ? labels.assistant
                        : labels.tool}
                  </h2>
                  <div
                    className={cn(
                      bubble,
                      entry.role === "user" &&
                        "rounded-tl-xl rounded-tr-sm border-transparent bg-primary/15 text-foreground",
                    )}
                  >
                    {entry.webSearch && (
                      <span className="flex items-center gap-1.5 text-xs font-medium">
                        <GlobeIcon aria-hidden="true" className="size-3.5" />
                        {labels.webSearch}
                      </span>
                    )}
                    {entry.role === "tool" ? (
                      <details>
                        <summary className="cursor-pointer text-sm focus-visible:outline-2 focus-visible:outline-ring">
                          {labels.result}
                        </summary>
                        <pre className="mt-2 max-h-48 overflow-auto text-xs break-all whitespace-pre-wrap">
                          {entry.text}
                        </pre>
                      </details>
                    ) : (
                      <p className="text-sm leading-7 whitespace-pre-wrap">{entry.text}</p>
                    )}
                    {!!entry.attachments.length && (
                      <div className="mt-3 flex flex-wrap gap-4">
                        {entry.attachments.map((file) => (
                          <AttachmentView
                            key={file.id}
                            client={client}
                            conversationId={conversation.id}
                            attachment={file}
                            labels={labels}
                          />
                        ))}
                      </div>
                    )}
                    {entry.download && client.download && (
                      <Button
                        className="py-2"
                        onClick={() =>
                          void run(async () => {
                            const file = await client.download!(conversation.id, entry.id);
                            const link = document.createElement("a");
                            link.href = file.url;
                            link.download = file.name;
                            link.rel = "noreferrer";
                            link.click();
                          })
                        }
                      >
                        <DownloadIcon aria-hidden="true" className="size-4" />
                        {labels.download}
                      </Button>
                    )}
                  </div>
                </article>
                {conversation.actions
                  .filter((action) => action.messageId === entry.id)
                  .map((action) => (
                    <AgentActionReview
                      key={action.id}
                      action={action}
                      labels={labels}
                      disabled={blocked}
                      renderAttachment={(file) => (
                        <AttachmentView
                          client={client}
                          conversationId={conversation.id}
                          attachment={file}
                          labels={labels}
                        />
                      )}
                      decide={(approve) =>
                        void run(async (request) => {
                          const chat = await client.decide({
                            conversationId: conversation.id,
                            actionId: action.id,
                            approve,
                          });
                          if (current(request)) {
                            setConversation(chat);
                            if (
                              chat.actions.find((item) => item.id === action.id)?.status ===
                              "succeeded"
                            )
                              notify(labels.updated);
                          }
                        })
                      }
                    >
                      {!action.preview.attachments &&
                        action.preview.attachmentIds?.map((id) => {
                          const file = conversation.messages
                            .flatMap((message) => message.attachments)
                            .find((file) => file.id === id);
                          return file ? (
                            <AttachmentView
                              key={id}
                              client={client}
                              conversationId={conversation.id}
                              attachment={file}
                              labels={labels}
                            />
                          ) : null;
                        })}
                    </AgentActionReview>
                  ))}
              </Fragment>
            ))}
            {stream && (
              <article data-role="assistant" className="flex min-w-0 flex-col items-start gap-2">
                <h2 className="mb-2 text-xs font-semibold text-muted-foreground">
                  {labels.assistant}
                </h2>
                <div className={bubble}>
                  <p className="text-sm leading-7 whitespace-pre-wrap">{stream}</p>
                </div>
              </article>
            )}
            {busy && <LoadingBadge label={labels.thinking} />}
          </div>
          <form
            onKeyDownCapture={submitFormOnShortcut}
            className="mx-auto mb-[max(0.5rem,env(safe-area-inset-bottom))] w-full max-w-5xl shrink-0 space-y-3 rounded-xl border border-border bg-background p-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring md:p-4 [@media(max-height:600px)]:space-y-2 [@media(max-height:600px)]:p-2"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <label htmlFor={`${uid}-message`} className="sr-only">
              {labels.message}
            </label>
            <textarea
              ref={composer}
              id={`${uid}-message`}
              rows={2}
              maxLength={32000}
              className={cn(
                field,
                "max-h-[min(12rem,25dvh)] resize-y border-0 bg-transparent px-1 leading-6 focus-visible:outline-none [@media(max-height:600px)]:h-10",
              )}
              placeholder={webSearch ? labels.searchPlaceholder : labels.placeholder}
              disabled={!operation || blocked || waiting}
              value={draft.text}
              onChange={(event) => updateDraft({ text: event.target.value })}
              onKeyDown={(event) => {
                if (
                  event.key !== "Enter" ||
                  event.shiftKey ||
                  event.ctrlKey ||
                  event.metaKey ||
                  event.altKey ||
                  event.nativeEvent.isComposing ||
                  event.nativeEvent.keyCode === 229 ||
                  event.defaultPrevented
                )
                  return;
                event.preventDefault();
                if (!event.repeat && !blocked && !waiting && canSend)
                  event.currentTarget.form?.requestSubmit();
              }}
            />
            {!!draft.attachments.length && (
              <ul aria-label={labels.attachments} className="flex flex-wrap gap-2">
                {draft.attachments.map((file) => (
                  <li
                    key={file.id}
                    className="flex min-w-0 items-center gap-1 rounded-md border border-border px-2"
                  >
                    <span className="text-sm break-all">{file.name}</span>
                    <IconTooltip label={labels.removeAttachment}>
                      <Button
                        variant="destructive"
                        aria-label={`${labels.removeAttachment}: ${file.name}`}
                        className="py-2"
                        disabled={blocked}
                        onClick={() =>
                          updateDraft({
                            attachments: draft.attachments.filter((item) => item.id !== file.id),
                          })
                        }
                      >
                        <XIcon aria-hidden="true" className="size-4" />
                      </Button>
                    </IconTooltip>
                  </li>
                ))}
              </ul>
            )}
            {failedFile && (
              <div className="flex flex-wrap items-center gap-2">
                <ErrorBadge>
                  {labels.attachmentFailed} {failedFile.name}
                </ErrorBadge>
                <Button className="py-2" disabled={busy} onClick={() => void upload(failedFile)}>
                  {labels.retry}
                </Button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex max-w-full flex-wrap items-center gap-2">
                <DropdownMenu>
                  <IconTooltip label={labels.add}>
                    <DropdownMenuTrigger
                      ref={addTrigger}
                      aria-label={labels.add}
                      disabled={!operation || blocked || !!waiting}
                      className={cn(
                        buttonStyles("outline", "icon"),
                        "rounded-full data-popup-open:bg-primary data-popup-open:text-primary-foreground",
                      )}
                    >
                      <PlusIcon aria-hidden="true" className="size-4" />
                    </DropdownMenuTrigger>
                  </IconTooltip>
                  <DropdownMenuContent
                    side="top"
                    sideOffset={8}
                    className="w-max max-w-[min(30rem,calc(100vw-1rem))] border border-border p-1.5"
                    finalFocus={() => {
                      if (focusMessage.current) {
                        focusMessage.current = false;
                        return composer.current;
                      }
                      return !driveOpen;
                    }}
                  >
                    <DropdownMenuItem
                      className="gap-3 px-3 py-2"
                      disabled={filesFull}
                      onClick={() => picker.current?.click()}
                    >
                      <PaperclipIcon aria-hidden="true" />
                      <MenuChoice
                        title={labels.photosAndFiles}
                        description={labels.uploadDescription}
                      />
                    </DropdownMenuItem>
                    {DrivePicker && (
                      <DropdownMenuItem
                        className="gap-3 px-3 py-2"
                        disabled={filesFull}
                        onClick={() => setDriveOpen(true)}
                      >
                        <pluginIcons.drive aria-hidden="true" className="size-4 shrink-0" />
                        <MenuChoice
                          title={labels.fromDrive}
                          description={labels.driveDescription}
                        />
                      </DropdownMenuItem>
                    )}
                    {operation?.supportsWebSearch && (
                      <DropdownMenuCheckboxItem
                        className="gap-3 py-2 pl-3"
                        checked={webSearch}
                        closeOnClick
                        onCheckedChange={(checked) => {
                          focusMessage.current = true;
                          updateDraft({ webSearch: checked });
                        }}
                      >
                        <GlobeIcon aria-hidden="true" className="size-4 shrink-0" />
                        <MenuChoice
                          title={labels.webSearch}
                          description={labels.webSearchDescription}
                        />
                      </DropdownMenuCheckboxItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
                {webSearch && (
                  <Button
                    aria-pressed="true"
                    disabled={blocked || !!waiting}
                    className="rounded-full border-primary bg-primary/10 text-primary"
                    onClick={() => {
                      updateDraft({ webSearch: false });
                      composer.current?.focus();
                    }}
                  >
                    <GlobeIcon aria-hidden="true" />
                    {labels.webSearch}
                    <XIcon aria-hidden="true" />
                  </Button>
                )}
                <input
                  ref={picker}
                  type="file"
                  className="hidden"
                  aria-label={labels.attach}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) selectFile(file);
                  }}
                />
                {operation?.attachmentOptions && operation.attachmentOptions.length > 1 && (
                  <div className="max-w-48">
                    <NativeSelect
                      aria-label={labels.imageUse}
                      value={attachmentOption}
                      className={field}
                      disabled={blocked}
                      onChange={(event) => setAttachmentOption(event.target.value)}
                    >
                      {operation.attachmentOptions.map((option, index) => (
                        <option key={index} value={String(index)}>
                          {option.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {conversation?.canResume && !waiting && (
                  <Button
                    className="py-2"
                    disabled={blocked || !!externalGeneration?.running}
                    onClick={() => void send(true)}
                  >
                    {errorText ? labels.retry : labels.resume}
                  </Button>
                )}
                {streaming ? (
                  <Button
                    className="py-2"
                    onClick={() => {
                      if (reply?.running) reply.stop();
                      else controller.current?.abort();
                      setStreaming(false);
                    }}
                  >
                    <SquareIcon aria-hidden="true" className="size-4" />
                    {labels.stop}
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    type="submit"
                    className="py-2"
                    disabled={
                      !operation ||
                      blocked ||
                      !!externalGeneration?.running ||
                      !!waiting ||
                      !canSend
                    }
                  >
                    <SendHorizontalIcon aria-hidden="true" className="size-4" />
                    {labels.send}
                  </Button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
      {active && DrivePicker && (
        <Dialog.Root open={driveOpen} onOpenChange={setDriveOpen}>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-50 bg-dark/50" />
            <Dialog.Popup
              finalFocus={addTrigger}
              className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-xl border border-border bg-popover p-5 text-popover-foreground"
            >
              <header className="mb-4 flex items-center justify-between gap-3">
                <Dialog.Title className="text-lg font-semibold">{labels.fromDrive}</Dialog.Title>
                <DialogCloseButton label={labels.close} />
              </header>
              {driveOpen && (
                <DrivePicker
                  onPick={(file) => {
                    setDriveOpen(false);
                    selectFile(file);
                  }}
                />
              )}
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      )}
      {active && crop && imageCrop && (
        <ImageCropDialog
          file={crop}
          {...imageCrop}
          labels={cropLabels}
          onCancel={() => setCrop(null)}
          onConfirm={(file) => upload(file, true)}
        />
      )}
      <Dialog.Root
        open={active && !!deleting}
        onOpenChange={(open) => {
          if (!busy && !open) setDeleting(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-dark/50" />
          <Dialog.Popup
            finalFocus={() =>
              deleteTrigger.current?.isConnected ? deleteTrigger.current : composer.current
            }
            className="fixed top-1/2 left-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-lg border border-border bg-popover p-6 text-popover-foreground"
          >
            <div className="flex items-start justify-between gap-3">
              <Dialog.Title className="text-lg font-semibold">{labels.deleteTitle}</Dialog.Title>
              <DialogCloseButton label={labels.close} disabled={busy} />
            </div>
            <Dialog.Description className="text-sm text-muted-foreground">
              {labels.deleteDescription}
              <span className="mt-2 block truncate font-medium text-foreground">
                {deleting?.title || labels.untitled}
              </span>
            </Dialog.Description>
            {errorText && <ErrorBadge>{errorText}</ErrorBadge>}
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close disabled={busy} className={buttonStyles()}>
                {labels.cancel}
              </Dialog.Close>
              <Button
                variant="destructive"
                className="py-2"
                disabled={busy}
                onClick={() =>
                  void run(async (request) => {
                    if (!deleting) return;
                    const target = deleting;
                    await client.remove(target.id);
                    if (current(request)) {
                      setHistory((history) => history.filter((chat) => chat.id !== target.id));
                      setDrafts((drafts) => {
                        const next = { ...drafts };
                        delete next[target.id];
                        return next;
                      });
                      setDeleting(null);
                      if (target.id === conversationId) {
                        setConversation(null);
                        setFocusAfterDelete(true);
                        onSelectionChange({ operationId, conversationId: null });
                      }
                    }
                  })
                }
              >
                {labels.confirmDelete}
              </Button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
