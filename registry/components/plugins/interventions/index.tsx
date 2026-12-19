"use client";
import { Dialog } from "@base-ui/react/dialog";
import { Popover } from "@base-ui/react/popover";
import {
  CheckIcon,
  InfoIcon,
  EllipsisIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  MailIcon,
  MapPinIcon,
  PaperclipIcon,
  PencilIcon,
  PhoneIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
  UserRoundPlusIcon,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";

import { BackArrow, breadcrumbLinkClass } from "@/components/back-link";
import { Button, buttonStyles, IconButton } from "@/components/buttons";
import { DataTable, tableColumn } from "@/components/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuTrigger,
} from "@/components/dropdown-menu";
import { IconTooltip } from "@/components/icon-tooltip";
import { LoadingTableRows } from "@/components/loading-indicator";
import { PickerDialog } from "@/components/picker-dialog";
import { EmployeeAvatar } from "@/components/plugins/employees/employee-avatar";
import {
  interventionsLabels,
  participantPickerLabels,
  type InterventionsLabels,
} from "@/components/plugins/interventions/labels";
import {
  interventionDraftSchema,
  interventionParticipantSchema,
  interventionInvitation,
  interventionMailing,
  invitationChanges,
  type SentInvitation,
  type Intervention,
  type InterventionDraft,
} from "@/components/plugins/interventions/model";
import {
  useOrganizerChange,
  type OrganizerSelection,
} from "@/components/plugins/interventions/organizer-menu";
import { RecordActionsMenu } from "@/components/record-deletion";
import { SplitButton } from "@/components/split-button";
import { StatusBadge } from "@/components/status";
import { TableSearch } from "@/components/table-search";
import { TableSortHeader, type TableSort } from "@/components/table-sort";
import { Tabs } from "@/components/tabs";
import { cn } from "@/components/utils/cn";
import {
  EditorLeaveDialog,
  useEditorNavigation,
  type EditorNavigationProps,
} from "@/components/utils/editor-navigation";
import {
  tableActionCellClass,
  tableActionHeaderClass,
  tableClass,
  tableRowClass,
  tableCellClass,
  tableHeaderClass,
  pluginDetailTitleClass,
  pluginPageClass,
  pluginTitleClass,
  tablePanelClass,
} from "@/components/utils/table-styles";

export { interventionsLabels } from "@/components/plugins/interventions/labels";
export type { InterventionsLabels } from "@/components/plugins/interventions/labels";
export {
  interventionDraftSchema,
  interventionInvitation,
  interventionMailing,
  reviseIntervention,
} from "@/components/plugins/interventions/model";
export type { Intervention, InterventionDraft } from "@/components/plugins/interventions/model";

const pageClass = `${pluginPageClass} ${tablePanelClass} space-y-6`;
const inputClass =
  "min-h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base font-medium text-primary outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 aria-invalid:border-destructive md:text-sm";
const labelClass = "text-sm text-muted-foreground";
const detailRowClass =
  "grid min-w-0 items-center gap-x-2 gap-y-1.5 min-[380px]:grid-cols-[5rem_minmax(0,1fr)]";

function localDate(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

// Keep the original index for validation errors and the saved invitation.
function participantRows(people: InterventionDraft["participants"]) {
  return people
    .map((person, index) => ({ person, index }))
    .sort((a, b) => Number(!!a.person.external) - Number(!!b.person.external));
}

function draftValues(value: InterventionDraft): InterventionDraft {
  const { title, location, startsAt, endsAt, participants, notes } = value;
  return {
    title,
    location,
    siteContact: value.siteContact ?? null,
    startsAt,
    endsAt,
    participants,
    notes,
  };
}

export function InterventionsList({
  interventions,
  loading,
  error,
  onRetry,
  onOpen,
  onCreate,
  locale = "en",
  labels: overrides,
  search = "",
  onSearchChange,
  sort,
  onSortChange,
  pagination,
}: {
  interventions: Intervention[];
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  onOpen: (intervention: Intervention) => void;
  onCreate?: () => void;
  locale?: string;
  labels?: Partial<InterventionsLabels>;
  search?: string;
  onSearchChange?: (value: string) => void;
  sort?: TableSort<"title" | "startsAt" | "location">;
  onSortChange?: (value: TableSort<"title" | "startsAt" | "location">) => void;
  pagination?: ReactNode;
}) {
  const l = { ...interventionsLabels, ...participantPickerLabels, ...overrides };
  const date = (value: string) =>
    new Date(value).toLocaleString(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      hourCycle: "h23",
    });
  return (
    <section className={pageClass} aria-label={l.title}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={pluginTitleClass}>{l.title}</h1>
        <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">
          {onSearchChange && (
            <TableSearch
              value={search}
              onValueChange={onSearchChange}
              label={l.search}
              placeholder={l.search}
              clearLabel={l.clearSearch}
            />
          )}
          {onCreate && (
            <Button variant="primary" onClick={onCreate}>
              <PlusIcon aria-hidden="true" />
              {l.create}
            </Button>
          )}
        </div>
      </header>
      <div className="overflow-x-auto">
        <DataTable
          className={tableClass}
          aria-label={l.title}
          aria-busy={loading}
          data={interventions}
          getRowId={(item) => item.id}
          headerRowClassName={tableRowClass}
          columns={[
            ...(["title", "startsAt"] as const).map((field) =>
              tableColumn(
                field,
                <TableSortHeader
                  field={field}
                  label={field === "title" ? l.name : l[field]}
                  value={sort}
                  onValueChange={onSortChange}
                />,
              ),
            ),
            tableColumn(
              "endsAt",
              <th scope="col" className={tableHeaderClass}>
                {l.endsAt}
              </th>,
            ),
            tableColumn(
              "location",
              <TableSortHeader
                field="location"
                label={l.location}
                value={sort}
                onValueChange={onSortChange}
              />,
            ),
            tableColumn(
              "participants",
              <th scope="col" className={tableHeaderClass}>
                {l.participants}
              </th>,
            ),
            tableColumn(
              "actions",
              <th scope="col" className={tableActionHeaderClass}>
                <span className="sr-only">{l.openIntervention}</span>
              </th>,
            ),
          ]}
          afterRows={
            loading && !interventions.length ? (
              <LoadingTableRows columns={6} label={l.loading} />
            ) : error ? (
              <tr>
                <td colSpan={6} className="p-6 text-center">
                  <div role="alert" className="space-y-3">
                    <p className="text-destructive">{l.loadError}</p>
                    {onRetry && <Button onClick={onRetry}>{l.retry}</Button>}
                  </div>
                </td>
              </tr>
            ) : !interventions.length ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground">
                  {l.empty}
                </td>
              </tr>
            ) : undefined
          }
          caption={
            loading && interventions.length > 0 ? (
              <caption className="caption-bottom text-muted-foreground">{l.loading}</caption>
            ) : undefined
          }
        >
          {(item) => (
            <tr className={tableRowClass}>
              <td className={tableCellClass}>
                <Button
                  variant="link"
                  className="block max-w-72 truncate text-inherit no-underline"
                  onClick={() => onOpen(item)}
                >
                  {item.title}
                </Button>
              </td>
              <td className={tableCellClass}>
                <time dateTime={item.startsAt}>{date(item.startsAt)}</time>
              </td>
              <td className={tableCellClass}>
                <time dateTime={item.endsAt}>{date(item.endsAt)}</time>
              </td>
              <td className={tableCellClass}>{item.location || "—"}</td>
              <td className={tableCellClass}>
                {participantRows(item.participants)
                  .map(({ person }) => person.name)
                  .join(", ") || "—"}
              </td>
              <td className={tableActionCellClass}>
                <IconTooltip label={l.openIntervention}>
                  <Button
                    size="icon"
                    aria-label={`${l.openIntervention}: ${item.title}`}
                    onClick={() => onOpen(item)}
                  >
                    <ChevronRightIcon aria-hidden="true" />
                  </Button>
                </IconTooltip>
              </td>
            </tr>
          )}
        </DataTable>
      </div>
      {pagination}
    </section>
  );
}

export type InterventionDelivery = {
  participantId: string;
  email: string;
  revision: number;
  status: "not-sent" | "pending" | "sent" | "delivered" | "failed";
};

type InterventionEditorProps = {
  initialLocation?: string;
  initialSiteContact?: InterventionDraft["siteContact"];
  createGuestId?: () => string;
  customers?: readonly { id: string; name: string; email: string; phone?: string }[];
  intervention?: Intervention;
  people: { id: string; name: string; email: string; phone?: string }[];
  onSave: (draft: InterventionDraft, expectedRevision?: number) => Promise<Intervention>;
  onBack: () => void;
  onSaved?: (value: Intervention) => void;
  /** Open the newly saved record in review. Never send from this callback. */
  onCreatedForReview?: (value: Intervention) => void;
  labels?: Partial<InterventionsLabels>;
} & EditorNavigationProps;

type InterventionDetailProps = Omit<
  InterventionEditorProps,
  "intervention" | "people" | "onSave" | "initialLocation" | "initialSiteContact"
> & {
  intervention: Intervention;
  people?: InterventionEditorProps["people"];
  onSave?: InterventionEditorProps["onSave"];
  /** Hosts without inline persistence may still navigate to their own editor. */
  onEdit?: () => void;
  /** The host opens confirmation and owns deletion and calendar cancellation. */
  onRequestDelete?: (saved: Intervention, trigger: HTMLButtonElement) => void;
  organizer?: { name: string; email: string };
  /** Opt in only when the delivery host handles CC and BCC. */
  onDownloadCalendarCopy?: (saved: Intervention) => void;
  organizerActions?: ReactNode;
  organizerRole?: ReactNode;
  organizerSelection?: OrganizerSelection;
  initialInvitationReview?: boolean;
  lastInvitation?: SentInvitation;
  currentResponsibleName?: string;
  onResend?: (id: string, revision: number) => Promise<void>;
  /** Keep the saved preview available while delivery is blocked. */
  sendDisabledReason?: string;
  onInvite?: (id: string, revision: number) => Promise<void>;
  getInterventionUrl?: (saved: Intervention) => string | undefined;
  deliveries?: InterventionDelivery[];
  locale?: string;
};

export function InterventionDetail(props: InterventionDetailProps) {
  return <InterventionForm {...props} />;
}

/** Remount on record or authorization-context changes, never on revision refresh alone. */
export function InterventionEditor(props: InterventionEditorProps) {
  return <InterventionForm {...props} initialEditing />;
}

function ParticipantPicker({
  people,
  participants,
  createGuestId,
  customers,
  onAdd,
  busy,
  l,
}: {
  people: InterventionEditorProps["people"];
  participants: InterventionDraft["participants"];
  customers: InterventionEditorProps["customers"];
  createGuestId: InterventionEditorProps["createGuestId"];
  onAdd: (person: InterventionDraft["participants"]) => void;
  busy: boolean;
  l: InterventionsLabels;
}) {
  const [open, setOpen] = useState(false);
  const labels = { ...participantPickerLabels, ...l };
  type Source = "employees" | "customers" | "guests";
  type Person = InterventionDraft["participants"][number];
  const [tab, setTab] = useState<Source>("employees");
  const [search, setSearch] = useState({ employees: "", customers: "", guests: "" });
  const [selected, setSelected] = useState<Person[]>([]);
  const [guest, setGuest] = useState({ name: "", email: "", phone: "" });
  const [error, setError] = useState("");
  const tabs: Source[] = ["employees"];
  if (createGuestId && customers) tabs.push("customers");
  if (createGuestId) tabs.push("guests");
  const source = (p: Person) => (p.customerId ? "customers" : p.external ? "guests" : "employees");
  const term = search[tab].trim().toLowerCase();
  const directory = tab === "customers" ? (customers ?? []) : people;
  const results = directory
    .filter((p) => [p.name, p.email].some((v) => v.toLowerCase().includes(term)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const full = participants.length + selected.length >= 100;
  const pending = Object.values(guest).some(Boolean);
  function remove(id: string) {
    setSelected(selected.filter((p) => p.id !== id));
    setError("");
  }
  function addGuest() {
    if (!createGuestId || full) return;
    const email = guest.email.trim();
    const parsed = interventionParticipantSchema.safeParse({
      ...guest,
      email,
      id: createGuestId(),
      external: true,
      ...(!email && { invitation: "none", contact: true }),
    });
    if (!parsed.success) return setError(l.guestError);
    if (
      email &&
      [...participants, ...selected].some((p) => p.email.toLowerCase() === email.toLowerCase())
    )
      return setError(l.duplicateEmail);
    setSelected([...selected, parsed.data]);
    setGuest({ name: "", email: "", phone: "" });
    setError("");
  }
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setTab("employees");
          setSelected([]);
          setGuest({ name: "", email: "", phone: "" });
          setSearch({ employees: "", customers: "", guests: "" });
          setError("");
        }
        setOpen(next);
      }}
    >
      <IconTooltip label={l.add}>
        <Dialog.Trigger
          type="button"
          aria-label={l.add}
          disabled={busy || participants.length >= 100 || (!createGuestId && !people.length)}
          className={buttonStyles("outline", "icon")}
        >
          <UserRoundPlusIcon aria-hidden="true" />
        </Dialog.Trigger>
      </IconTooltip>
      <PickerDialog title={l.add} closeLabel={labels.close} className="max-w-xl p-4 sm:p-6">
        <Tabs.Root
          value={tab}
          onValueChange={(next) => setTab(next as Source)}
          className="flex min-h-0 flex-col gap-3"
        >
          <Tabs.List
            aria-label={l.participants}
            className="justify-between gap-1 [&_button]:gap-1 [&_button]:px-0 max-sm:[&_button]:text-xs"
          >
            {tabs.map((t) => (
              <Tabs.Tab key={t} value={t}>
                {labels[t]}{" "}
                <span className="text-muted-foreground">
                  {selected.filter((p) => source(p) === t).length}
                </span>
              </Tabs.Tab>
            ))}
          </Tabs.List>
          <Tabs.Panel value={tab} key={tab} className="min-h-0 overflow-auto p-1">
            {tab === "guests" ? (
              <div className="grid gap-3">
                {(["name", "email", "phone"] as const).map((k) => (
                  <label key={k} className="grid gap-1">
                    {k === "name" ? l.guestName : k === "email" ? l.guestEmail : l.contactPhone}
                    <input
                      className={inputClass}
                      type={k === "email" ? "email" : k === "phone" ? "tel" : "text"}
                      value={guest[k]}
                      onChange={(e) => {
                        setGuest({ ...guest, [k]: e.target.value });
                        setError("");
                      }}
                    />
                  </label>
                ))}
                {error && (
                  <p role="alert" className="text-destructive">
                    {error}
                  </p>
                )}
                <Button disabled={busy || full} onClick={addGuest}>
                  <PlusIcon />
                  {labels.addGuest}
                </Button>
                {selected
                  .filter((p) => source(p) === "guests")
                  .map((p) => (
                    <div className="flex items-center justify-between gap-2" key={p.id}>
                      <span className="min-w-0 truncate">
                        {p.name} · {p.email || p.phone}
                      </span>
                      <IconButton
                        variant="destructive"
                        label={l.remove + " " + p.name}
                        onClick={() => remove(p.id)}
                      >
                        <Trash2Icon />
                      </IconButton>
                    </div>
                  ))}
              </div>
            ) : (
              <>
                <input
                  type="search"
                  className={inputClass}
                  aria-label={tab === "customers" ? labels.searchCustomers : labels.searchEmployees}
                  placeholder={
                    tab === "customers" ? labels.searchCustomers : labels.searchEmployees
                  }
                  value={search[tab]}
                  onChange={(e) => setSearch({ ...search, [tab]: e.target.value })}
                />
                <p className="my-3 text-xs text-muted-foreground">
                  {results.length
                    ? (tab === "customers" ? labels.customerCount : labels.employeeCount)
                        .replace("{shown}", String(results.length))
                        .replace("{total}", String(directory.length))
                    : tab === "customers"
                      ? labels.noCustomers
                      : labels.noEmployees}
                </p>
                <div className="grid max-h-[38dvh] gap-2 overflow-auto p-1">
                  {results.map(({ id, name, email, phone }) => {
                    const customer = tab === "customers";
                    const match = (p: Person) =>
                      customer ? p.customerId === id : !p.external && p.id === id;
                    const chosen = selected.find(match);
                    const taken = [...participants, ...selected].some(
                      (p) => match(p) || (!!email && p.email.toLowerCase() === email.toLowerCase()),
                    );
                    return (
                      <label
                        key={id}
                        className="flex cursor-pointer items-center gap-3 rounded-md border border-border p-3 hover:border-primary has-checked:border-primary has-checked:bg-accent has-disabled:cursor-default has-disabled:opacity-60"
                      >
                        <EmployeeAvatar employee={{ name }} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{name}</span>
                          <span className="block truncate text-muted-foreground">
                            {email || phone || labels.noContact}
                          </span>
                        </span>
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          checked={!!chosen || participants.some(match)}
                          disabled={busy || (!chosen && (full || taken || (customer && !email)))}
                          onChange={() => {
                            if (chosen) return remove(chosen.id);
                            setSelected([
                              ...selected,
                              {
                                id: customer && createGuestId ? createGuestId() : id,
                                name,
                                email,
                                phone,
                                ...(customer && { customerId: id, external: true as const }),
                              },
                            ]);
                          }}
                        />
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </Tabs.Panel>
        </Tabs.Root>
        {pending && <p className="text-xs text-muted-foreground">{labels.pendingGuest}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span aria-live="polite" className="mr-auto text-xs">
            {selected.length} {labels.selected}
          </span>
          <Button onClick={() => setOpen(false)}>{l.cancel}</Button>
          <Button
            variant="primary"
            disabled={
              busy || pending || !selected.length || selected.length + participants.length > 100
            }
            onClick={() => {
              onAdd(selected);
              setOpen(false);
            }}
          >
            {l.add}
          </Button>
        </div>
      </PickerDialog>
    </Dialog.Root>
  );
}

function ContactValue({
  value,
  href,
  labels,
}: {
  value: string;
  href?: string;
  labels: typeof interventionsLabels;
}) {
  const [result, setResult] = useState<{ ok: boolean } | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), result.ok ? 2000 : 5000);
    return () => window.clearTimeout(timer);
  }, [result]);
  const phone = href?.startsWith("tel:");
  const Icon = phone ? PhoneIcon : MailIcon;
  return (
    <span className="relative z-[1] inline-flex items-center">
      {href && (
        <a
          href={href}
          aria-label={(phone ? labels.call : labels.compose) + " · " + value}
          className="inline-flex min-h-9 min-w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:ring-2"
        >
          <Icon className="size-3.5" aria-hidden="true" />
        </a>
      )}
      <Button
        variant="plain"
        aria-label={labels.copy + " · " + value}
        className="inline-flex min-h-9 items-center rounded select-text hover:underline focus-visible:ring-2"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setResult({ ok: true });
          } catch {
            setResult({ ok: false });
          }
        }}
      >
        <span>{value}</span>
      </Button>
      <output
        className={
          result?.ok === false ? "max-w-40 text-xs whitespace-normal text-destructive" : "sr-only"
        }
      >
        {result && (result.ok ? labels.copied : labels.copyFailed)}
      </output>
      {result?.ok && (
        <CheckIcon
          aria-hidden="true"
          className={cn(
            "pointer-events-none size-4 bg-card text-status-success-foreground",
            href && "absolute left-0",
          )}
        />
      )}
    </span>
  );
}

function ContactCell({
  labels,
  field,
  value,
  label,
  onCommit,
}: {
  labels: typeof interventionsLabels;
  field: "name" | "phone" | "email";
  value: string;
  label: string;
  onCommit?: (text: string) => void;
}) {
  // Keep the revision and row from when this edit started, even if the host refreshes.
  const [edit, setEdit] = useState<{ original: string; commit: (text: string) => void } | null>(
    null,
  );
  const cancelled = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const focus = useCallback((input: HTMLInputElement | null) => {
    input?.focus();
    input?.select();
  }, []);
  if (edit)
    return (
      <input
        ref={focus}
        className={cn(inputClass, field === "email" ? "w-56" : "w-40")}
        type={field === "phone" ? "tel" : field === "email" ? "email" : "text"}
        aria-label={label}
        defaultValue={edit.original}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || !["Escape", "Enter"].includes(e.key)) return;
          e.preventDefault();
          e.stopPropagation();
          cancelled.current = e.key === "Escape";
          e.currentTarget.blur();
          requestAnimationFrame(() => trigger.current?.focus());
        }}
        onBlur={(e) => {
          const next = e.currentTarget.value.trim();
          setEdit(null);
          if (!cancelled.current && next !== edit.original) edit.commit(next);
        }}
      />
    );
  const href =
    field === "email"
      ? "mailto:" + value
      : field === "phone"
        ? "tel:" + value.replaceAll(" ", "")
        : undefined;
  const action = value ? (
    <ContactValue key={value} value={value} href={href} labels={labels} />
  ) : null;
  if (!onCommit) return action ?? <span>{value || "—"}</span>;
  return (
    <span className="inline-flex items-center gap-1">
      {action}
      <Button
        ref={trigger}
        variant="plain"
        aria-label={label}
        className={cn(
          "inline-flex min-h-10 min-w-8 items-center justify-center rounded-md px-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 md:min-h-8",
          "static after:absolute after:inset-0",
        )}
        onClick={() => {
          cancelled.current = false;
          setEdit({ original: value, commit: onCommit });
        }}
      >
        {action ? (
          <PencilIcon className="size-3.5" aria-hidden="true" />
        ) : (
          <span className="text-foreground hover:underline">{value || "—"}</span>
        )}
      </Button>
    </span>
  );
}
function InterventionForm({
  intervention,
  people = [],
  onSave,
  onSaved,
  onCreatedForReview,
  initialInvitationReview = false,
  lastInvitation,
  currentResponsibleName,
  onResend,
  onBack,
  onEdit,
  onRequestDelete,
  organizer,
  onDownloadCalendarCopy,
  organizerActions,
  organizerRole,
  organizerSelection,
  sendDisabledReason,
  onInvite,
  getInterventionUrl,
  deliveries,
  locale = "en",
  onNavigationStateChange,
  blockedNavigation,
  labels: overrides,
  initialEditing = false,
  initialLocation = "",
  initialSiteContact = null,
  createGuestId,
  customers,
}: Omit<InterventionDetailProps, "intervention"> & {
  intervention?: Intervention;
  initialEditing?: boolean;
  initialLocation?: string;
  initialSiteContact?: InterventionDraft["siteContact"];
}) {
  const l = { ...interventionsLabels, ...participantPickerLabels, ...overrides };
  const prefix = `factory-intervention-${useId()}`;
  const [previewOnOpen, setPreviewOnOpen] = useState(initialInvitationReview);
  const [saved, setSaved] = useState(intervention);
  const current =
    intervention && (!saved || intervention.revision > saved.revision) ? intervention : saved;
  const changes = current
    ? invitationChanges(
        { ...current, responsibleName: currentResponsibleName },
        lastInvitation,
        !!onDownloadCalendarCopy,
      )
    : { changed: false, removed: [] };
  const upToDate = !!lastInvitation && !changes.changed;
  const [editTarget, setEditTarget] = useState<keyof InterventionDraft | null>(
    initialEditing ? "title" : null,
  );
  const editing = editTarget !== null;
  const [automaticEnd, setAutomaticEnd] = useState(!intervention);
  const focus = useCallback((element: HTMLElement | null) => element?.focus(), []);
  const [draft, setDraft] = useState<InterventionDraft>(() => {
    const start = new Date();
    start.setSeconds(0, 0);
    return (
      (intervention ? draftValues(intervention) : undefined) ?? {
        title: "",
        location: initialLocation,
        siteContact: initialSiteContact,
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + 3600000).toISOString(),
        participants: [],
        notes: "",
      }
    );
  });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState("");
  const [invalidField, setInvalidField] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [leaving, setLeaving] = useState<"back" | "cancel" | null>(null);
  const navigation = useEditorNavigation(dirty, busy, onNavigationStateChange);
  const [inlineSaving, setInlineSaving] = useState(false);
  const value = editing || inlineSaving ? draft : (current ?? draft);
  const pageTitle = value.title || l.newTitle;
  function edit(name: keyof InterventionDraft) {
    if (!onSave || busy || !current) return;
    setPreviewOnOpen(false);
    setSaved(current);
    setDraft(draftValues(current));
    setAutomaticEnd(false);
    setEditTarget(name);
    setError("");
    setFeedback("");
  }
  const editable = (name: keyof InterventionDraft, label: string, content: ReactNode) =>
    onSave ? (
      <Button
        variant="plain"
        aria-label={label}
        aria-describedby={`${prefix}-${name}-value`}
        disabled={busy}
        onClick={() => edit(name)}
        className={cn(
          "block min-h-10 min-w-0 rounded-md py-1 text-start text-primary hover:bg-primary/5 focus-visible:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          name === "title"
            ? "h-auto w-full px-0 text-foreground"
            : "-mx-2 px-2 text-base font-medium",
          (name === "startsAt" || name === "endsAt") && "max-w-xs",
        )}
      >
        <span id={`${prefix}-${name}-value`}>{content}</span>
      </Button>
    ) : (
      content
    );
  function change(next: Partial<InterventionDraft>) {
    if (!editing && current) edit("participants");
    const updated = { ...(!editing && current ? draftValues(current) : draft), ...next };
    setDraft(updated);
    setDirty(!saved || JSON.stringify(updated) !== JSON.stringify(draftValues(saved)));
    setFeedback("");
    setError("");
    setInvalidField(null);
  }
  function cancel() {
    setDirty(false);
    setEditTarget(null);
    setLeaving(null);
    setError("");
    setInvalidField(null);
  }
  function updateRow(next: Partial<InterventionDraft>) {
    if (editing || !current) {
      change(next);
      return;
    }
    void save(onSaved, { ...draftValues(current), ...next });
  }
  async function save(afterSave = onSaved, inline?: InterventionDraft) {
    if (!onSave || inFlight.current || (!inline && saved && !dirty)) return;
    if (inline) {
      setSaved(current);
      setDraft(inline);
      setDirty(true);
      setFeedback("");
      setInvalidField(null);
    }
    const parsed = interventionDraftSchema.safeParse(inline ?? draft);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const invalid = issue.path.join("-");
      setInvalidField(invalid);
      setError(
        issue.message === "intervention_recipient_duplicate"
          ? l.duplicateEmail
          : invalid.endsWith("-phone")
            ? l.contactPhoneError
            : invalid.endsWith("-name")
              ? l.contactNameError
              : invalid.endsWith("-email")
                ? l.contactEmailError
                : invalid.startsWith("participants-")
                  ? l.guestError
                  : invalid === "endsAt" && Date.parse(draft.endsAt) <= Date.parse(draft.startsAt)
                    ? l.dateError
                    : l.error,
      );
      if (inline) setEditTarget("participants");
      requestAnimationFrame(() => document.getElementById(`${prefix}-${invalid}`)?.focus());
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      setInlineSaving(!!inline);
      const next = await onSave(parsed.data, inline ? current?.revision : saved?.revision);
      setSaved(next);
      setDraft(draftValues(next));
      setDirty(false);
      setEditTarget(null);
      setFeedback(l.saved);
      navigation.resume(() => afterSave?.(next));
    } catch (cause) {
      if (inline) setEditTarget("participants");
      setError(
        cause instanceof Error && cause.message === "intervention_conflict" ? l.conflict : l.error,
      );
    } finally {
      setInlineSaving(false);
      inFlight.current = false;
      setBusy(false);
    }
  }
  const transfer = useOrganizerChange(organizer, organizerSelection);
  const contact = value.siteContact;
  const [expanded, expand] = useState(false);
  const [sort, order] = useState({ column: -1, direction: 1 });
  type Person = InterventionDraft["participants"][number];
  const isOrganizer = (p: Person) =>
    !p.external && !!organizer && p.email.toLowerCase() === organizer.email.toLowerCase();
  const rows = participantRows(value.participants);
  if (contact)
    rows.push({
      index: -1,
      person: {
        ...contact,
        id: "",
        email: contact.email ?? "",
        external: true,
        contact: true,
        invitation: "none",
      },
    });
  if (organizer && !rows.some(({ person }) => isOrganizer(person)))
    rows.push({ index: -2, person: { ...organizer, id: "" } });
  const columns = [l.contactName, l.role, l.type, l.delivery, l.email, l.phone, l.status];
  const kind = (p: Person) =>
    p.customerId ? l.customer : p.external ? l.externalGuest : l.employee;
  const roles = (p: Person) =>
    [p.lead && l.responsible, isOrganizer(p) && l.organizer, p.contact && l.siteContact].filter(
      (v): v is string => !!v,
    );
  function status(p: Person) {
    if (isOrganizer(p)) return "—";
    if (p.invitation === "none") return l.excluded;
    if (p.invitation && !onDownloadCalendarCopy) return l.noCopy;
    if (!deliveries) return "—";
    const d = deliveries.find((d) => d.participantId === p.id && d.email === p.email);
    if (!d) return l.untracked;
    if (!(lastInvitation ? upToDate : d.revision === current?.revision)) return l.outdated;
    return l[d.status === "not-sent" ? "notSent" : d.status];
  }
  const deliveryLabel = (p: Person) =>
    p.invitation === "none" ? l.none : (p.invitation?.toUpperCase() ?? l.to);
  const sortValue = (p: Person) =>
    [
      p.name,
      roles(p).join(),
      kind(p),
      isOrganizer(p) ? "" : deliveryLabel(p),
      p.email,
      p.phone ?? "",
      status(p),
    ][sort.column];
  if (sort.column >= 0)
    rows.sort((a, b) => sort.direction * sortValue(a.person).localeCompare(sortValue(b.person)));
  function setInvitation(index: number, choice: string) {
    const invitation =
      choice === "cc" || choice === "bcc" || choice === "none" ? choice : undefined;
    patch(index, { invitation });
  }
  const canConvert = !!createGuestId && value.participants.length < 100;
  function patch(index: number, fields: Partial<Person>) {
    if (index === -1 && contact) {
      if ("invitation" in fields || "contact" in fields) {
        if (!createGuestId || !canConvert) return;
        const guest: Person = {
          id: createGuestId(),
          name: contact.name,
          phone: contact.phone,
          email: contact.email ?? "",
          external: true,
          contact: true,
          invitation: "none",
          ...fields,
        };
        updateRow({ siteContact: null, participants: [...value.participants, guest] });
      } else updateRow({ siteContact: { ...contact, ...fields } });
      return;
    }
    updateRow({
      participants: value.participants.map((p, i) =>
        index === i ? { ...p, ...fields } : fields.lead ? { ...p, lead: undefined } : p,
      ),
    });
  }
  function addParticipant(person: InterventionDraft["participants"]) {
    change({ ...draftValues(value), participants: [...value.participants, ...person] });
  }
  const reviewCreation = !current && onCreatedForReview;
  const canInvite =
    value.participants.some((p) => !p.invitation) &&
    value.participants.every((p) => p.invitation || p.email.trim());
  const actionButtons = editing ? (
    <div className="flex shrink-0 justify-end gap-2 self-end sm:self-auto">
      <Button
        disabled={busy}
        onClick={() => (dirty ? setLeaving("cancel") : current ? cancel() : onBack())}
      >
        {l.cancel}
      </Button>
      {reviewCreation ? (
        <SplitButton
          type="submit"
          form={`${prefix}-form`}
          disabled={busy}
          menuLabel={l.createOptions}
          menuFinalFocus={() =>
            document.querySelector<HTMLElement>(
              `[id^="${prefix}-"]:is(:invalid, [aria-invalid=true])`,
            ) ?? true
          }
          menu={
            <>
              <DropdownMenuItem
                disabled={!canInvite}
                className="min-h-10 md:min-h-8"
                onClick={() => {
                  const form = document.getElementById(`${prefix}-form`);
                  if (form instanceof HTMLFormElement && form.reportValidity())
                    void save(reviewCreation);
                }}
              >
                <MailIcon aria-hidden="true" />
                {l.createAndReview}
              </DropdownMenuItem>
              {!canInvite && (
                <p className="max-w-60 px-2 py-1 text-xs text-muted-foreground">
                  {l.invitationMissing}
                </p>
              )}
            </>
          }
        >
          {busy ? l.saving : l.create}
        </SplitButton>
      ) : (
        <Button
          type="submit"
          form={`${prefix}-form`}
          variant="primary"
          disabled={busy || (!!current && !dirty)}
        >
          {busy ? l.saving : current ? l.save : l.create}
        </Button>
      )}
    </div>
  ) : onSave || onEdit ? (
    <Button
      className="shrink-0"
      disabled={busy}
      onClick={() => (onSave ? edit("title") : onEdit?.())}
    >
      <PencilIcon aria-hidden="true" />
      {l.edit}
    </Button>
  ) : null;
  return (
    <section className={cn(pluginPageClass, "space-y-2 [overflow-wrap:anywhere]")}>
      <Button
        variant="plain"
        className={cn(
          breadcrumbLinkClass,
          "group/back-link min-w-0 gap-2 ps-0! disabled:no-underline disabled:opacity-50",
        )}
        onClick={() => (dirty ? setLeaving("back") : onBack())}
        disabled={busy}
      >
        <BackArrow />
        <span className="truncate" title={l.back}>
          {l.back}
        </span>
      </Button>
      <header
        className={cn(
          "mb-5 flex items-start justify-between gap-3",
          editing && "flex-col sm:flex-row sm:items-center",
        )}
      >
        <h1 aria-label={pageTitle} className={cn(pluginDetailTitleClass, "w-full flex-1")}>
          {editing ? (
            <input
              ref={editTarget === "title" ? focus : undefined}
              id={`${prefix}-title`}
              aria-label={l.name}
              aria-invalid={invalidField === "title" || undefined}
              aria-describedby={invalidField === "title" ? `${prefix}-error` : undefined}
              form={`${prefix}-form`}
              required
              maxLength={200}
              disabled={busy}
              className={cn(inputClass, "text-xl font-semibold sm:text-2xl md:text-2xl")}
              value={draft.title}
              placeholder={l.newTitle}
              onChange={(e) => change({ title: e.target.value })}
            />
          ) : (
            editable(
              "title",
              l.name,
              <span className="line-clamp-2 wrap-anywhere whitespace-normal" title={pageTitle}>
                {pageTitle}
              </span>,
            )
          )}
        </h1>

        {actionButtons}
        {current && !editing && onRequestDelete && (
          <RecordActionsMenu
            label={l.actions}
            deleteLabel={l.deleteIntervention}
            disabled={busy}
            onDelete={(trigger) => onRequestDelete(current, trigger)}
          />
        )}
      </header>
      {invalidField === "title" && error && (
        <p id={`${prefix}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className={cn(tablePanelClass, "space-y-6")}>
        {transfer.dialog}
        <EditorLeaveDialog
          open={Boolean(leaving || blockedNavigation)}
          pending={busy}
          labels={{
            unsavedTitle: l.discard,
            unsavedDescription: l.discardPrompt,
            discardChanges: l.discard,
            cancel: l.cancel,
            pending: l.saving,
          }}
          onCancel={() => {
            setLeaving(null);
            blockedNavigation?.reset();
          }}
          onDiscard={() =>
            navigation.resume(
              blockedNavigation?.proceed ?? (leaving === "cancel" && current ? cancel : onBack),
            )
          }
        />
        <form
          id={`${prefix}-form`}
          onSubmit={(e) => {
            e.preventDefault();
            if (editing) void save();
          }}
          className="space-y-6"
        >
          <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-6">
            <div className="grid gap-2">
              {(["startsAt", "endsAt"] as const).map((name) => (
                <div key={name} className={detailRowClass}>
                  <span className={labelClass}>
                    {l[name]}
                    {editing && <span aria-hidden="true"> *</span>}
                  </span>
                  {editing ? (
                    <input
                      ref={editTarget === name ? focus : undefined}
                      id={`${prefix}-${name}`}
                      aria-label={l[name]}
                      aria-invalid={invalidField === name || undefined}
                      aria-describedby={invalidField === name ? `${prefix}-error` : undefined}
                      type="datetime-local"
                      onInvalid={(event) => {
                        if (!event.currentTarget.validity.rangeUnderflow) return;
                        event.preventDefault();
                        setInvalidField(name);
                        setError(l.dateError);
                        event.currentTarget.focus();
                      }}
                      min={
                        name === "endsAt" && draft.startsAt
                          ? localDate(new Date(Date.parse(draft.startsAt) + 60_000).toISOString())
                          : undefined
                      }
                      required
                      className={cn(inputClass, "max-w-xs tabular-nums")}
                      value={draft[name] ? localDate(draft[name]) : ""}
                      onChange={(e) => {
                        const next = e.target.value ? new Date(e.target.value).toISOString() : "";
                        if (name === "endsAt") setAutomaticEnd(false);
                        change({
                          [name]: next,
                          ...(name === "startsAt" && automaticEnd && next
                            ? { endsAt: new Date(Date.parse(next) + 3600000).toISOString() }
                            : {}),
                        });
                      }}
                    />
                  ) : (
                    editable(
                      name,
                      l[name],
                      value[name] ? (
                        <time
                          dateTime={value[name]}
                          className="grid max-w-xs grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-2 tabular-nums"
                        >
                          <span>
                            {new Date(value[name]).toLocaleDateString(locale, {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                          <span className="font-semibold">
                            {new Date(value[name]).toLocaleTimeString(locale, {
                              hour: "2-digit",
                              minute: "2-digit",
                              hourCycle: "h23",
                            })}
                          </span>
                        </time>
                      ) : (
                        l[name]
                      ),
                    )
                  )}
                  {invalidField === name && error && (
                    <p
                      id={`${prefix}-error`}
                      role="alert"
                      className="text-sm text-destructive min-[380px]:col-start-2"
                    >
                      {error}
                    </p>
                  )}
                </div>
              ))}
              <div className={detailRowClass}>
                <span className={labelClass}>{l.location}</span>
                {editing ? (
                  <input
                    ref={editTarget === "location" ? focus : undefined}
                    id={`${prefix}-location`}
                    aria-label={l.location}
                    className={inputClass}
                    maxLength={500}
                    value={draft.location}
                    onChange={(e) => change({ location: e.target.value })}
                  />
                ) : (
                  editable("location", l.location, value.location || "—")
                )}
              </div>
            </div>
            <div className="grid gap-2 border-t border-border pt-5">
              <h2 className={labelClass}>{l.notes}</h2>
              {editing ? (
                <textarea
                  ref={editTarget === "notes" ? focus : undefined}
                  id={`${prefix}-notes`}
                  aria-label={l.notes}
                  rows={3}
                  maxLength={20000}
                  className={cn(inputClass, "py-2")}
                  value={draft.notes}
                  onChange={(e) => change({ notes: e.target.value })}
                />
              ) : (
                editable(
                  "notes",
                  l.notes,
                  <span className="whitespace-pre-wrap">{value.notes || "—"}</span>,
                )
              )}
            </div>
            <section
              className="min-w-0 space-y-3 border-t border-border pt-5"
              aria-label={l.participants}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="mr-auto text-base font-semibold">
                  {l.participants}{" "}
                  <span className="font-normal text-muted-foreground">({rows.length})</span>
                </h2>
                {rows.length > 5 && (
                  <Button
                    className="ml-auto"
                    aria-pressed={expanded}
                    onClick={() => expand(!expanded)}
                  >
                    {expanded ? l.collapse : l.expand}
                  </Button>
                )}
                {!editing && !busy && organizerActions}
                {onSave && (
                  <ParticipantPicker
                    people={people}
                    participants={value.participants}
                    createGuestId={createGuestId}
                    customers={customers}
                    onAdd={addParticipant}
                    busy={busy}
                    l={l}
                  />
                )}
              </div>
              <div className={cn("overflow-auto", expanded ? "max-h-[75dvh]" : "max-h-80")}>
                <DataTable
                  aria-label={l.participants}
                  className={tableClass}
                  data={rows}
                  getRowId={(r) => (r.index < 0 ? String(r.index) : "p-" + r.person.id)}
                  headClassName="sticky top-0 z-20 bg-card"
                  columns={[
                    ...columns.map((name, i) =>
                      tableColumn(
                        String(i),
                        <th
                          className={tableHeaderClass}
                          aria-sort={
                            sort.column === i
                              ? sort.direction === 1
                                ? "ascending"
                                : "descending"
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            className="cursor-pointer text-muted-foreground hover:underline"
                            onClick={() =>
                              order({
                                column: i,
                                direction: sort.column === i ? -sort.direction : 1,
                              })
                            }
                          >
                            {name}
                            {sort.column === i ? (sort.direction === 1 ? " ↑" : " ↓") : ""}
                          </button>
                        </th>,
                      ),
                    ),
                    tableColumn(
                      "actions",
                      onSave && (
                        <th className={tableActionHeaderClass}>
                          <span className="sr-only">{l.actions}</span>
                        </th>
                      ),
                    ),
                  ]}
                >
                  {({ person: p, index }) => {
                    const org = isOrganizer(p);
                    const roleNames = roles(p);
                    const roleAction = org && !editing && !organizerSelection && organizerRole;
                    const eligible = !p.external && organizerSelection?.employeeIds.includes(p.id);
                    const badges = roleNames
                      .filter((name) => !roleAction || name !== l.organizer)
                      .map((name) => (
                        <StatusBadge key={name} tone={name === l.siteContact ? "pending" : "info"}>
                          {name}
                        </StatusBadge>
                      ));
                    const title = p.name + " · " + (roleNames.join(", ") || kind(p));
                    const field = (key: "name" | "email" | "phone") => {
                      const id =
                        (index === -1 ? "siteContact" : "participants-" + index) + "-" + key;
                      const text = p[key];
                      if (
                        editing &&
                        index !== -2 &&
                        (index === -1 || key === "phone" || (p.external && createGuestId))
                      )
                        return (
                          <input
                            className={cn(inputClass, key === "email" ? "w-56" : "w-40")}
                            aria-label={
                              index === -1
                                ? l.siteContact +
                                  " · " +
                                  (key === "name"
                                    ? l.contactName
                                    : key === "phone"
                                      ? l.contactPhone
                                      : l.contactEmail)
                                : key === "phone"
                                  ? l.contactPhone
                                  : key === "name"
                                    ? l.guestName
                                    : l.guestEmail
                            }
                            id={prefix + "-" + id}
                            aria-invalid={invalidField === id}
                            type={key === "email" ? "email" : key === "phone" ? "tel" : "text"}
                            value={text ?? ""}
                            onChange={(e) => patch(index, { [key]: e.target.value })}
                          />
                        );
                      const canEdit =
                        onSave &&
                        index !== -2 &&
                        (index === -1 || key === "phone" || (p.external && createGuestId));
                      return (
                        <ContactCell
                          labels={l}
                          field={key}
                          value={text ?? ""}
                          label={[
                            l.edit,
                            p.name,
                            key === "phone" ? l.phone : key === "email" ? l.email : l.contactName,
                          ].join(" · ")}
                          onCommit={canEdit ? (next) => patch(index, { [key]: next }) : undefined}
                        />
                      );
                    };
                    return (
                      <tr className={cn(tableRowClass, "last:border-b-0")}>
                        <td className={cn(tableCellClass, "relative font-semibold")}>
                          {field("name")}
                        </td>
                        <td className={tableCellClass}>
                          <div className="flex items-center gap-1">
                            {roleAction}
                            {onSave &&
                            (index >= 0 ||
                              (index === -1 && canConvert && !!(p.email || p.phone))) ? (
                              <DropdownMenu>
                                <DropdownMenuTrigger
                                  type="button"
                                  aria-label={title}
                                  className="inline-flex min-h-10 items-center gap-1 hover:underline"
                                >
                                  {badges.length ? badges : "—"}
                                  <ChevronDownIcon className="size-3" />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent>
                                  {!p.external && (
                                    <DropdownMenuCheckboxItem
                                      checked={!!p.lead}
                                      closeOnClick
                                      onCheckedChange={(v) =>
                                        patch(index, { lead: v ? true : undefined })
                                      }
                                    >
                                      {l.responsible}
                                    </DropdownMenuCheckboxItem>
                                  )}
                                  {organizerSelection && !p.external && (
                                    <DropdownMenuCheckboxItem
                                      checked={org}
                                      disabled={
                                        org ||
                                        !eligible ||
                                        editing ||
                                        busy ||
                                        organizerSelection.disabled
                                      }
                                      closeOnClick
                                      onCheckedChange={() => transfer.select(p)}
                                    >
                                      {l.organizer}
                                    </DropdownMenuCheckboxItem>
                                  )}
                                  <DropdownMenuCheckboxItem
                                    checked={!!p.contact}
                                    closeOnClick
                                    onCheckedChange={(v) =>
                                      patch(index, { contact: v ? true : undefined })
                                    }
                                  >
                                    {l.siteContact}
                                  </DropdownMenuCheckboxItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            ) : roleAction && !badges.length ? null : badges.length ? (
                              badges
                            ) : (
                              "—"
                            )}
                          </div>
                        </td>
                        <td className={tableCellClass}>
                          <StatusBadge
                            tone={p.external ? (p.customerId ? "success" : "neutral") : "info"}
                          >
                            {kind(p)}
                          </StatusBadge>
                        </td>
                        <td className={tableCellClass}>
                          {org ? (
                            "—"
                          ) : onSave && (index >= 0 || canConvert) ? (
                            <select
                              className="min-h-10 rounded-md bg-background px-1 hover:bg-muted"
                              aria-label={l.delivery + " · " + p.name}
                              value={p.invitation ?? "to"}
                              onChange={(e) => setInvitation(index, e.target.value)}
                            >
                              <option value="to" disabled={!p.email}>
                                {l.to}
                              </option>
                              <option value="cc" disabled={!p.email}>
                                CC
                              </option>
                              <option value="bcc" disabled={!p.email}>
                                BCC
                              </option>
                              <option value="none">{l.none}</option>
                            </select>
                          ) : (
                            deliveryLabel(p)
                          )}
                        </td>
                        <td className={cn(tableCellClass, "relative")}>{field("email")}</td>
                        <td className={cn(tableCellClass, "relative")}>{field("phone")}</td>
                        <td className={tableCellClass}>
                          <StatusBadge
                            tone={
                              status(p) === l.failed
                                ? "error"
                                : status(p) === l.delivered
                                  ? "success"
                                  : "neutral"
                            }
                          >
                            {status(p)}
                          </StatusBadge>
                        </td>
                        {onSave && (
                          <td className={tableActionCellClass}>
                            <IconButton
                              disabled={org}
                              variant="destructive"
                              label={l.remove + " " + p.name}
                              onClick={() =>
                                change(
                                  index === -1
                                    ? { siteContact: null }
                                    : {
                                        participants: value.participants.filter(
                                          (_, i) => index !== i,
                                        ),
                                      },
                                )
                              }
                            >
                              <Trash2Icon />
                            </IconButton>
                          </td>
                        )}
                      </tr>
                    );
                  }}
                </DataTable>
              </div>
              {value.participants.some((p) => p.invitation === "cc" || p.invitation === "bcc") && (
                <p className={labelClass}>
                  {onDownloadCalendarCopy ? l.copyNotice : l.copiesPending}
                </p>
              )}
              {!rows.length && <p className={labelClass}>{l.noParticipants}</p>}
            </section>
          </fieldset>
          {error &&
            invalidField !== "title" &&
            invalidField !== "startsAt" &&
            invalidField !== "endsAt" && (
              <p id={`${prefix}-error`} role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          {feedback && <output className="block text-sm">{feedback}</output>}
          {editing && <p className="text-sm text-muted-foreground">{l.saveHelp}</p>}
        </form>
        {current && (onInvite || sendDisabledReason) && (
          <InterventionInvitation
            onDownloadCalendarCopy={onDownloadCalendarCopy}
            changes={changes}
            upToDate={upToDate}
            onResend={onResend}
            key={`${current.id}-${current.revision}-${editing}`}
            initialReview={previewOnOpen}
            saved={current}
            organizer={organizer}
            sendDisabledReason={sendDisabledReason}
            onInvite={onInvite}
            interventionUrl={getInterventionUrl?.(current)}
            disabled={editing || inlineSaving}
            onBusyChange={setBusy}
            l={l}
            locale={locale}
          />
        )}
      </div>
    </section>
  );
}

function InterventionInvitation({
  onDownloadCalendarCopy,
  changes,
  upToDate,
  onResend,
  initialReview,
  saved,
  organizer,
  sendDisabledReason,
  onInvite,
  interventionUrl,
  disabled,
  onBusyChange,
  l,
  locale,
}: {
  onDownloadCalendarCopy?: InterventionDetailProps["onDownloadCalendarCopy"];
  changes: ReturnType<typeof invitationChanges>;
  upToDate: boolean;
  onResend?: InterventionDetailProps["onResend"];
  organizer?: InterventionDetailProps["organizer"];
  initialReview: boolean;
  saved: Intervention;
  onInvite?: InterventionDetailProps["onInvite"];
  sendDisabledReason?: string;
  interventionUrl?: string;
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  l: InterventionsLabels;
  locale: string;
}) {
  const reasonId = `factory-invitation-reason-${useId()}`;
  const [reviewing, setReviewing] = useState(initialReview);
  const focusPreview = useCallback(
    (preview: HTMLElement | null) => {
      if (initialReview) preview?.scrollIntoView({ block: "nearest" });
    },
    [initialReview],
  );
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  let invitation: ReturnType<typeof interventionInvitation> | undefined;
  const invited = saved.participants.filter((p) => !p.invitation);
  const attendees = invited.filter((p) => p.email.toLowerCase() !== organizer?.email.toLowerCase());
  const cc = onDownloadCalendarCopy ? saved.participants.filter((p) => p.invitation === "cc") : [];
  const bcc = onDownloadCalendarCopy
    ? saved.participants.filter((p) => p.invitation === "bcc")
    : [];
  const hasCopies = cc.length + bcc.length > 0;
  const hasMail = invited.length > 0 || hasCopies;
  let unavailable = hasMail ? l.invitationMissing : l.noParticipants;
  try {
    if (hasCopies) {
      if (!organizer) throw new Error("intervention_organizer_missing");
      const {
        event: { participants, organizer: _organizer, ...snapshot },
        sequence,
      } = interventionMailing(saved, organizer, interventionUrl);
      invitation = { ...snapshot, sequence, recipients: participants };
    } else invitation = interventionInvitation(saved, interventionUrl, changes.removed.length > 0);
  } catch (cause) {
    if (!(cause instanceof Error) || !cause.message.startsWith("intervention_recipient_"))
      unavailable = l.invitationUnavailable;
  }
  async function invite() {
    if (inFlight.current || disabled || !invitation || !onInvite || sendDisabledReason) return;
    inFlight.current = true;
    setBusy(true);
    onBusyChange(true);
    setError("");
    setFeedback("");
    try {
      const send = upToDate ? onResend : onInvite;
      if (!send) return;
      await send(saved.id, saved.revision);
      setFeedback(hasMail ? l.invitationSent : l.cancellationSent);
      setReviewing(false);
    } catch {
      setError(l.invitationError);
    } finally {
      inFlight.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }
  return (
    <section className="space-y-3 border-t border-border pt-5" aria-label={l.invitation}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{l.invitation}</h2>
          {changes.changed && (
            <output className="text-sm text-muted-foreground">{l.updatePending}</output>
          )}
          {organizer && (
            <Popover.Root>
              <Popover.Trigger
                openOnHover
                aria-label={l.organizer}
                className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <InfoIcon className="size-4" aria-hidden="true" />
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner sideOffset={6} className="z-50">
                  <Popover.Popup className="max-w-[min(20rem,calc(100vw-2rem))] space-y-1 rounded-md border bg-popover p-3 text-sm break-words text-popover-foreground shadow-md">
                    <Popover.Title className="font-medium">{l.organizer}</Popover.Title>
                    <p>
                      {organizer.name} · {organizer.email}
                    </p>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          )}
        </div>
        {reviewing ? (
          <Button
            className="min-w-36"
            disabled={busy}
            onClick={() => {
              setReviewing(false);
              setError("");
            }}
          >
            {l.cancel}
          </Button>
        ) : (
          <Button
            className="min-w-36"
            disabled={disabled || busy || !invitation}
            onClick={() => {
              setFeedback("");
              setReviewing(true);
            }}
          >
            <MailIcon aria-hidden="true" />
            {l.reviewInvitation}
          </Button>
        )}
      </div>
      {organizer && reviewing && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
          <div className="grid min-w-0 gap-1 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <span className={labelClass}>{l.organizer}</span>
            <span className="wrap-anywhere">
              {organizer.name} <span className="text-muted-foreground">{organizer.email}</span>
            </span>
          </div>
        </div>
      )}
      {reviewing && !disabled && changes.removed.length > 0 && (
        <p className="text-sm wrap-anywhere">
          {l.cancellationRecipients} · {changes.removed.map((p) => p.email).join(", ")}
        </p>
      )}
      {disabled || !invitation ? (
        <p className={labelClass}>{disabled ? l.saveBeforeInvite : unavailable}</p>
      ) : reviewing ? (
        <section
          className="scroll-mt-20 space-y-4"
          tabIndex={-1}
          ref={focusPreview}
          aria-label={l.emailPreview}
        >
          <div className="grid gap-1.5 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <span className={labelClass}>
              {l.recipients} ({attendees.length})
            </span>
            <ul className="flex max-h-32 min-w-0 flex-wrap gap-x-4 gap-y-1 overflow-y-auto text-sm wrap-anywhere">
              {participantRows(attendees).map(({ person }) => (
                <li key={person.id} className="min-w-0">
                  {person.email}
                  {person.external && (
                    <span className="text-muted-foreground">
                      {" "}
                      ({person.customerId ? l.customer : l.externalGuest})
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {cc.length > 0 && (
            <p className="text-sm wrap-anywhere">
              CC ({cc.length}) · {cc.map((p) => p.email).join(", ")}
            </p>
          )}
          {bcc.length > 0 && (
            <p className="text-sm">
              BCC ({bcc.length}) · {l.hiddenCopies}
            </p>
          )}
          {attendees.some((person) => person.external) && (
            <p className={labelClass}>{l.guestNotice}</p>
          )}
          <article className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4 wrap-anywhere sm:p-5">
            <h3 className="font-semibold">{invitation.title}</h3>
            <p className="flex items-start gap-2 text-sm tabular-nums">
              <CalendarDaysIcon
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              {new Intl.DateTimeFormat(locale, {
                dateStyle: "medium",
                timeStyle: "short",
                hourCycle: "h23",
              }).formatRange(new Date(invitation.startsAt), new Date(invitation.endsAt))}
            </p>
            {invitation.location && (
              <p className="flex items-start gap-2 text-sm">
                <MapPinIcon
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                {invitation.location}
              </p>
            )}
            {invitation.description && (
              <p className="max-w-prose pt-2 whitespace-pre-wrap">{invitation.description}</p>
            )}
            {invitation.url && (
              <a
                href={invitation.url}
                className="block w-fit text-sm text-primary underline underline-offset-4"
              >
                {l.openIntervention}
              </a>
            )}
            {attendees.length > 0 && (
              <p className="mt-4 flex items-center gap-2 border-t border-border pt-3 text-sm text-muted-foreground">
                <PaperclipIcon className="size-4 shrink-0" aria-hidden="true" />
                {l.previewHelp}
              </p>
            )}
            {hasCopies && onDownloadCalendarCopy && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <span className={labelClass}>{l.copyImport}</span>
                <Button onClick={() => onDownloadCalendarCopy(saved)}>
                  <CalendarDaysIcon aria-hidden="true" />
                  {l.addCalendar}
                </Button>
              </div>
            )}
          </article>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {sendDisabledReason && (
              <p id={reasonId} className="me-auto text-sm text-muted-foreground">
                {sendDisabledReason}
              </p>
            )}
            {upToDate ? (
              <>
                <span className={labelClass}>{l.invitationCurrent}</span>
                {onResend && hasMail && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      type="button"
                      disabled={busy}
                      aria-label={l.resendInvitation}
                      className="inline-flex size-8 items-center justify-center rounded-md border border-border hover:bg-muted"
                    >
                      <EllipsisIcon className="size-4" aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => void invite()}>
                        {l.resendInvitation}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </>
            ) : (
              <Button
                variant="primary"
                aria-describedby={sendDisabledReason ? reasonId : undefined}
                disabled={busy || !onInvite || !!sendDisabledReason}
                onClick={() => void invite()}
              >
                <SendIcon aria-hidden="true" />
                {busy
                  ? l.sending
                  : changes.changed
                    ? hasMail
                      ? l.sendUpdate
                      : l.sendCancellation
                    : l.sendInvitation}
              </Button>
            )}
          </div>
        </section>
      ) : (
        saved.notes && <p className={labelClass}>{l.invitationHelp}</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!changes.changed && feedback && <output className="block text-sm">{feedback}</output>}
    </section>
  );
}
