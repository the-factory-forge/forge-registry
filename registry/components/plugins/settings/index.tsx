import { useRef, useSyncExternalStore, useState, type ReactNode } from "react";

import { Button } from "@/components/buttons";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

import { labels } from "./labels";
import { companySchema, type Company } from "./model";
export const inputClass =
  "mt-1 block min-h-10 w-full rounded-md border border-transparent bg-transparent px-2 py-2 text-base font-medium text-primary hover:bg-secondary/50 group-data-[editing]:border-border group-data-[editing]:bg-background placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring sm:text-sm";
export type SettingsLocale = keyof typeof labels;
export type SectionControls = {
  editCompany: () => void;
  dirty: () => void;
  save: (task: () => Promise<void>) => Promise<void>;
  pending: boolean;
  header?: ReactNode;
};
const subscribe = () => () => {};
export function Settings({
  company,
  locale,
  onSave,
  section,
  initialSection = false,
  publicHint,
}: {
  company: Company;
  locale: SettingsLocale;
  onSave: (company: Company) => Promise<void>;
  section?: { label: string; render: (controls: SectionControls) => ReactNode };
  initialSection?: boolean;
  publicHint?: string;
}) {
  const l = labels[locale];
  const [other, setOther] = useState(Boolean(initialSection && section));

  const formArea = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [reset, setReset] = useState(0);
  const [draft, setDraft] = useState(company);
  const mutation = useMutationAction(other);

  const [state, setState] = useState<"idle" | "dirty" | "pending" | "saved" | "error">("idle");
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const pending = !ready || state === "pending";
  const shown = editing || state === "pending" ? draft : company;
  function edit() {
    if (editing || pending) return;
    setDraft(company);
    setEditing(true);
    setState("idle");
  }
  function cancel() {
    setEditing(false);
    setReset((n) => n + 1);
    setState("idle");
  }
  function change(next: boolean) {
    if (next === other || pending) return;
    if ((state === "dirty" || state === "error") && !window.confirm(l.discard)) return;
    setEditing(false);
    setOther(next);
    setDraft(company);
    setState("idle");
  }
  function dirty() {
    setEditing(true);
    setState("dirty");
  }
  async function save(task: () => Promise<void>) {
    if (pending) return;
    setState("pending");
    setEditing(false);
    const saved = await mutation.run(task);
    if (!mutation.isCurrent()) return;
    setEditing(!saved);
    setState(saved ? "saved" : "error");
  }
  const header = (
    <div className="mb-4 flex min-h-10 flex-wrap items-center justify-between gap-2">
      <h2 className="font-sans text-base font-semibold">{other ? section?.label : l.company}</h2>
      <div className="flex flex-wrap items-center gap-2">
        {state === "pending" && (
          <output className="text-sm text-muted-foreground">{l.saving}</output>
        )}
        {state === "saved" && <output className="text-sm text-muted-foreground">{l.saved}</output>}
        {editing ? (
          <>
            <Button onClick={cancel}>{l.cancel}</Button>
            <Button variant="primary" disabled={state === "idle"} type="submit">
              {state === "error" ? l.retry : l.save}
            </Button>
          </>
        ) : (
          <Button
            disabled={pending}
            onClick={() => {
              edit();
              formArea.current?.querySelector<HTMLInputElement>("input:not([disabled])")?.focus();
            }}
          >
            {l.edit}
          </Button>
        )}
      </div>
    </div>
  );
  return (
    <section className="w-full max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold">{l.title}</h1>
      <div className="flex gap-5 border-b border-border">
        {[l.contact, ...(section ? [section.label] : [])].map((label, index) => (
          <button
            key={label}
            type="button"
            disabled={pending}
            aria-pressed={other === Boolean(index)}
            onClick={() => change(Boolean(index))}
            className="border-b-2 border-transparent py-2 text-sm font-semibold text-muted-foreground aria-pressed:border-primary aria-pressed:text-foreground"
          >
            {label}
          </button>
        ))}
      </div>
      <div className="rounded-xl border border-border p-4 sm:p-6">
        {state === "error" && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {l.error}
          </p>
        )}
        <div
          key={reset}
          ref={formArea}
          className="group"
          data-editing={editing ? "" : undefined}
          onFocus={(e) => {
            if (e.target.matches("input,textarea")) edit();
          }}
        >
          {other && section ? (
            section.render({ editCompany: () => change(false), dirty, save, pending, header })
          ) : (
            <form
              aria-label={l.company}
              onSubmit={(e) => {
                e.preventDefault();
                if (!editing || state === "idle") return;
                const parsed = companySchema.safeParse(draft);
                if (!parsed.success) {
                  const field = e.currentTarget.elements.namedItem(
                    String(parsed.error.issues[0].path[0]),
                  );
                  if (field instanceof HTMLInputElement) {
                    field.setCustomValidity(l.invalid);
                    field.reportValidity();
                  }
                  return;
                }
                const value = parsed.data;
                void save(async () => {
                  await onSave(value);
                  setDraft(value);
                });
              }}
            >
              {header}
              <fieldset
                className="grid min-w-0 gap-4 text-sm text-muted-foreground sm:grid-cols-2"
                disabled={pending}
              >
                {publicHint && <p className="text-muted-foreground sm:col-span-2">{publicHint}</p>}
                {(Object.keys(companySchema.shape) as (keyof Company)[]).map((key) => (
                  <label
                    key={key}
                    className={key === "name" || key === "country" ? "sm:col-span-2" : "min-w-0"}
                  >
                    {l[key]}
                    <input
                      name={key}
                      required={key !== "number"}
                      type={key === "email" ? "email" : key === "phone" ? "tel" : "text"}
                      pattern={key === "country" ? "[A-Za-z]{2}" : undefined}
                      maxLength={
                        key === "country"
                          ? 2
                          : key === "email"
                            ? 254
                            : key === "number" || key === "zip"
                              ? 16
                              : 120
                      }
                      className={inputClass}
                      placeholder="—"
                      value={shown[key]}
                      onChange={(e) => {
                        e.currentTarget.setCustomValidity("");
                        dirty();
                        setDraft({ ...shown, [key]: e.target.value });
                      }}
                    />
                  </label>
                ))}
              </fieldset>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
