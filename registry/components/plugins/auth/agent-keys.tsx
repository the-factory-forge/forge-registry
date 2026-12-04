"use client";
import { Dialog } from "@base-ui/react/dialog";
import { CopyIcon, PlusIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { Button, IconButton } from "@/components/buttons";
import { DataTable, tableColumn } from "@/components/data-table";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { useLoadingActivity, LoadingBadge, LoadingSkeleton } from "@/components/loading-indicator";
import { securityLabels, type SecurityLabels } from "@/components/plugins/auth/account-labels";
import {
  accountCardClass,
  accountInputClass,
  accountDialogClass,
  accountDate,
} from "@/components/plugins/auth/account-styles";
import { ErrorBadge } from "@/components/status";
import { statusBadgeClass } from "@/components/status-toggle";
import { useTableSelection, type TableDeletionOptions } from "@/components/table-selection";
import { TableSortHeader, useTableSort, type TableSortProps } from "@/components/table-sort";
import {
  TableStatusFilter,
  useTableStatusFilter,
  type TableStatusFilterProps,
} from "@/components/table-status-filter";
import { cn } from "@/components/utils/cn";
import { destructiveActionClass } from "@/components/utils/destructive-action";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";
import { sortTableRows } from "@/components/utils/table-sort-state";
import { tableActionCellClass, tableActionHeaderClass } from "@/components/utils/table-styles";

export interface AgentKey {
  id: string;
  name: string;
  createdAt: Date | string;
  lastUsedAt: Date | string | null;
  expiresAt: Date | string;
  expired: boolean;
  revoked?: boolean;
}
export const AGENT_KEY_SORT_FIELDS = ["name", "status", "created", "lastUsed", "expires"] as const;
type AgentKeySortField = (typeof AGENT_KEY_SORT_FIELDS)[number];
export const agentKeyStatuses = ["active", "expired", "revoked"] as const;
type AgentKeyStatus = (typeof agentKeyStatuses)[number];
function agentKeyStatus(key: AgentKey): AgentKeyStatus {
  return key.revoked ? "revoked" : key.expired ? "expired" : "active";
}

export interface AgentKeysProps
  extends TableSortProps<AgentKeySortField>, TableStatusFilterProps<AgentKeyStatus> {
  keys?: AgentKey[];
  loading?: boolean;
  error?: boolean;
  onRetry: () => void;
  onCreate?: (input: { name: string; expiresAt: Date }) => Promise<{ token: string }>;
  onDelete: (id: string) => Promise<void>;
  labels?: Partial<SecurityLabels>;
  locale?: string;
  className?: string;
}
export function AgentKeys(props: AgentKeysProps) {
  return (
    <ActionToastProvider closeLabel={props.labels?.done}>
      <AgentKeysContent {...props} />
    </ActionToastProvider>
  );
}
function KeyDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  closeLabel,
  busy = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  children: ReactNode;
  closeLabel: string;
  busy?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-dark/50" />
        <Dialog.Popup className={accountDialogClass}>
          <div
            data-dialog-header
            className="sticky top-0 z-20 -mx-6 space-y-2 bg-popover px-6 pt-5 pb-0 backdrop-blur-sm supports-[backdrop-filter]:bg-popover/80"
          >
            <div className="flex items-start justify-between gap-3">
              <Dialog.Title className="min-w-0 flex-1 text-lg font-semibold break-words">
                {title}
              </Dialog.Title>
              <DialogCloseButton label={closeLabel} disabled={busy} />
            </div>
            <Dialog.Description className="text-sm text-muted-foreground">
              {description}
            </Dialog.Description>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function AgentKeysContent({
  keys,
  loading = false,
  error = false,
  onRetry,
  onCreate,
  onDelete,
  labels: overrides,
  locale,
  className,
  statusFilter: controlledStatus,
  onStatusFilterChange,
  ...sortProps
}: AgentKeysProps) {
  const statusFilter = useTableStatusFilter({
    statusFilter: controlledStatus,
    onStatusFilterChange,
  });
  const { status } = statusFilter;
  useLoadingActivity(loading);
  const labels = useMemo(() => ({ ...securityLabels, ...overrides }), [overrides]);
  const id = `factory-agent-key-${useId()}`;
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("");
  const [maxExpiry, setMaxExpiry] = useState("");
  const [failure, setFailure] = useState("");
  const [secret, setSecret] = useState("");
  const order = useTableSort(sortProps, undefined, undefined, {
    owner: "auth",
    key: "keys",
    fields: AGENT_KEY_SORT_FIELDS,
  });
  const sortedKeys = useMemo(
    () =>
      sortTableRows(
        (keys ?? []).filter((key) => !status || agentKeyStatus(key) === status),
        order.value,
        (key, field) => {
          switch (field) {
            case "name":
              return key.name;
            case "status":
              return labels[agentKeyStatus(key)];
            case "created":
              return new Date(key.createdAt).getTime();
            case "expires":
              return new Date(key.expiresAt).getTime();
            case "lastUsed":
              return key.lastUsedAt && new Date(key.lastUsedAt).getTime();
          }
        },
        (key) => key.id,
        locale,
      ),
    [keys, status, order.value, labels, locale],
  );
  const selection = useTableSelection(sortedKeys, status);
  const selectedKeys = selection.selected;
  const { deletion } = selection;
  const deleting = deletion.items;
  const [createPending, setCreatePending] = useState(false);
  const pending = createPending || selection.pending;
  const bulkDisabled = error || loading || pending || selectedKeys.length === 0;
  const lock = useRef(false);
  const notify = useActionToast();
  const deletionOptions: TableDeletionOptions<AgentKey> = {
    onDelete: (key) => onDelete(key.id),
    onComplete: (count) => notify(count > 1 ? labels.keysDeleted : labels.deleted),
  };
  const closeSecret = () => {
    setSecret("");
    setFailure("");
  };
  return (
    <section className={cn(accountCardClass, className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h2 className="font-semibold">{labels.keys}</h2>
          {labels.keysDescription && (
            <p className="text-sm text-muted-foreground">{labels.keysDescription}</p>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <TableStatusFilter
            {...statusFilter}
            label={labels.filterByStatus}
            allLabel={labels.allStatuses}
            options={agentKeyStatuses.map((value) => ({
              value,
              label: labels[value],
              className:
                value === "active"
                  ? "bg-status-success text-status-success-foreground"
                  : "bg-status-canceled text-status-canceled-foreground",
            }))}
          />
          {onCreate && (
            <Button
              variant="primary"
              className="md:min-h-10"
              disabled={!keys || error || pending}
              onClick={() => {
                const now = Date.now();
                const date = new Date(now + 30 * 86400000);
                date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
                setExpiry(date.toISOString().slice(0, 16));
                const maxDate = new Date(now + 90 * 86400000);
                maxDate.setMinutes(maxDate.getMinutes() - maxDate.getTimezoneOffset());
                setMaxExpiry(maxDate.toISOString().slice(0, 16));
                setName("");
                setFailure("");
                setCreating(true);
              }}
            >
              <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
              {labels.createKey}
            </Button>
          )}
        </div>
      </div>
      <div className="mt-5 min-h-24 min-w-0" aria-busy={loading}>
        {error && (
          <div className="flex flex-wrap items-center gap-2">
            <ErrorBadge>{labels.keysError}</ErrorBadge>
            <Button className="md:min-h-10" disabled={loading} onClick={onRetry}>
              <RefreshCwIcon className="size-4 shrink-0" aria-hidden="true" />
              {labels.retry}
            </Button>
          </div>
        )}
        {!keys ? (
          !error && (
            <div className="space-y-3">
              <LoadingBadge label={labels.loadingKeys} />
              <LoadingSkeleton className="h-12 w-full" />
              <LoadingSkeleton className="h-12 w-full" />
            </div>
          )
        ) : !sortedKeys.length ? (
          <p className="py-6 text-muted-foreground">
            {status ? labels.noMatchingKeys : labels.noKeys}
          </p>
        ) : (
          <div className="relative overflow-x-auto">
            <DataTable
              className="w-full text-sm"
              data={sortedKeys}
              getRowId={(key) => key.id}
              columns={[
                tableColumn(
                  "select",
                  <th scope="col" className="w-10">
                    <label className="inline-flex size-10 items-center justify-center">
                      <input
                        type="checkbox"
                        aria-label={labels.selectAllKeys}
                        className="size-4 cursor-pointer accent-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
                        checked={selection.all}
                        ref={(input) => {
                          if (input) {
                            input.indeterminate = selection.mixed;
                          }
                        }}
                        disabled={error || loading || pending}
                        onChange={(event) => selection.toggleAll(event.target.checked)}
                      />
                    </label>
                  </th>,
                ),
                ...AGENT_KEY_SORT_FIELDS.map((field) =>
                  tableColumn(
                    field,
                    <TableSortHeader {...order} field={field} label={labels[field]} />,
                  ),
                ),
                tableColumn(
                  "actions",
                  <th scope="col" className={cn(tableActionHeaderClass, "w-14")}>
                    <span className="sr-only">{labels.actions}</span>
                    <div className="h-10">
                      <IconButton
                        className={cn(
                          "md:min-h-10",
                          "size-10 p-0",
                          bulkDisabled
                            ? "bg-background text-foreground disabled:hover:bg-background"
                            : "border-transparent",
                          destructiveActionClass,
                        )}
                        label={`${labels.deleteSelectedKeys} (${selectedKeys.length})`}
                        disabled={bulkDisabled}
                        onClick={() => {
                          deletion.open(deletionOptions);
                        }}
                      >
                        <Trash2Icon className="size-4 shrink-0" aria-hidden="true" />
                      </IconButton>
                    </div>
                  </th>,
                ),
              ]}
              headerRowClassName="border-b border-border"
            >
              {(key) => (
                <tr className="border-b border-border last:border-0">
                  <td>
                    <label className="inline-flex size-10 items-center justify-center">
                      <input
                        type="checkbox"
                        aria-label={`${labels.selectKey} ${key.name}`}
                        className="size-4 cursor-pointer accent-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
                        checked={selection.isSelected(key.id)}
                        disabled={error || loading || pending}
                        onChange={(event) => selection.toggle(key.id, event.target.checked)}
                      />
                    </label>
                  </td>
                  <td className="max-w-56 truncate p-2 font-medium">{key.name}</td>
                  <td className="p-2">
                    <span
                      className={cn(
                        statusBadgeClass,
                        key.expired || key.revoked
                          ? "bg-status-canceled text-status-canceled-foreground"
                          : "bg-status-success text-status-success-foreground",
                      )}
                    >
                      {labels[agentKeyStatus(key)]}
                    </span>
                  </td>
                  <td className="p-2 whitespace-nowrap tabular-nums">
                    {accountDate(key.createdAt, locale)}
                  </td>
                  <td className="p-2 whitespace-nowrap tabular-nums">
                    {key.lastUsedAt ? accountDate(key.lastUsedAt, locale) : labels.never}
                  </td>
                  <td className="p-2 whitespace-nowrap tabular-nums">
                    {accountDate(key.expiresAt, locale)}
                  </td>
                  <td className={tableActionCellClass}>
                    <IconButton
                      variant="destructive"
                      className={"size-10 border-transparent p-0 md:min-h-10"}
                      label={`${labels.delete} ${key.name}`}
                      disabled={error || loading || pending}
                      onClick={() => {
                        deletion.open(deletionOptions, [key]);
                      }}
                    >
                      <Trash2Icon className="size-4 shrink-0" aria-hidden="true" />
                    </IconButton>
                  </td>
                </tr>
              )}
            </DataTable>
          </div>
        )}
      </div>
      <KeyDialog
        closeLabel={labels.close ?? labels.cancel}
        busy={pending}
        open={creating}
        onOpenChange={(open) => {
          if (!lock.current) setCreating(open);
        }}
        title={labels.newKey}
        description={labels.createDescription}
      >
        <form
          onKeyDownCapture={submitFormOnShortcut}
          className="contents"
          aria-busy={pending}
          onSubmit={async (event) => {
            event.preventDefault();
            if (lock.current || error || !onCreate) return;
            const expiresAt = new Date(expiry);
            const now = Date.now();
            if (
              !name.trim() ||
              name.trim().length > 100 ||
              !Number.isFinite(expiresAt.getTime()) ||
              expiresAt.getTime() <= now ||
              expiresAt.getTime() > now + 90 * 86400000
            ) {
              setFailure(labels.invalidKey);
              return;
            }
            lock.current = true;
            setCreatePending(true);
            setFailure("");
            try {
              const { token } = await onCreate({ name: name.trim(), expiresAt });
              setCreating(false);
              setSecret(token);
            } catch {
              setFailure(labels.createError);
            } finally {
              lock.current = false;
              setCreatePending(false);
            }
          }}
        >
          <div className="grid gap-2">
            <label htmlFor={`${id}-name`}>{labels.name}</label>
            <input
              id={`${id}-name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              required
              autoComplete="off"
              readOnly={pending}
              className={accountInputClass}
            />
          </div>
          <div className="grid gap-2">
            <label htmlFor={`${id}-expiry`}>{labels.expiryDate}</label>
            <input
              id={`${id}-expiry`}
              type="datetime-local"
              max={maxExpiry}
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              required
              readOnly={pending}
              className={accountInputClass}
            />
          </div>
          <div className="min-h-5 text-sm text-destructive">
            {failure && <ErrorBadge>{failure}</ErrorBadge>}
          </div>
          <div
            data-dialog-footer
            className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-2 bg-popover px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-popover/80"
          >
            <Button disabled={pending} onClick={() => setCreating(false)}>
              {labels.cancel}
            </Button>
            <Button variant="primary" type="submit" disabled={pending || error}>
              {pending ? labels.creating : labels.createKey}
            </Button>
          </div>
        </form>
      </KeyDialog>
      <KeyDialog
        closeLabel={labels.close ?? labels.cancel}
        open={Boolean(secret)}
        onOpenChange={(open) => {
          if (!open) closeSecret();
        }}
        title={labels.keyCreated}
        description={labels.copyDescription}
      >
        <input
          aria-label={labels.newKey}
          value={secret}
          readOnly
          className={cn(accountInputClass, "font-mono")}
          onFocus={(e) => e.target.select()}
        />
        <div className="min-h-5 text-sm text-destructive">
          {failure && <ErrorBadge>{failure}</ErrorBadge>}
        </div>
        <div
          data-dialog-footer
          className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-2 bg-popover px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-popover/80"
        >
          <Button className="md:min-h-10" onClick={closeSecret}>
            {labels.done}
          </Button>
          <Button
            variant="primary"
            className="md:min-h-10"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(secret);
                notify(labels.copied);
              } catch {
                setFailure(labels.copyError);
              }
            }}
          >
            <CopyIcon className="size-4 shrink-0" aria-hidden="true" />
            {labels.copy}
          </Button>
        </div>
      </KeyDialog>
      <KeyDialog
        closeLabel={labels.close ?? labels.cancel}
        busy={pending}
        open={deleting.length > 0}
        onOpenChange={(open) => {
          if (!open) deletion.close();
        }}
        title={deleting.length > 1 ? labels.deleteKeys : labels.deleteKey}
        description={
          <>
            {deleting.length > 1 ? labels.deleteKeysDescription : labels.deleteDescription}{" "}
            <strong>{deleting.map((key) => key.name).join(", ")}</strong>
          </>
        }
      >
        <div className="min-h-5 text-sm text-destructive">
          {deletion.failure && (
            <ErrorBadge>
              {deletion.attempted > 1 ? labels.deleteKeysError : labels.deleteError}
            </ErrorBadge>
          )}
        </div>
        <div
          data-dialog-footer
          className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-2 bg-popover px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-popover/80"
        >
          <Button disabled={pending} onClick={() => deletion.close()}>
            {labels.cancel}
          </Button>
          <Button
            variant="destructive"
            disabled={pending || loading || error}
            onClick={() => {
              if (!pending && !loading && !error) void deletion.confirm(deletionOptions);
            }}
          >
            {pending ? labels.deleting : labels.delete}
          </Button>
        </div>
      </KeyDialog>
    </section>
  );
}
