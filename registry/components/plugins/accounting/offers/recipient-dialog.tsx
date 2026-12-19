"use client";
import { Dialog } from "@base-ui/react/dialog";
import { ContactRoundIcon, SearchIcon, XIcon, CheckIcon } from "lucide-react";
import { useState } from "react";

import { Button, IconButton } from "@/components/buttons";
import type { offerLabels, offerEditorLabels } from "@/components/plugins/accounting/offers/labels";
import {
  addressSchema,
  recipientAddressLines,
  type OfferAddress,
  type OfferRecipient,
} from "@/components/plugins/accounting/offers/model";
import { inputClass } from "@/components/plugins/customers/ui";

function copy(c: OfferRecipient): OfferAddress {
  const city = c.city?.trim() ?? "";
  const postal = city.match(/^\d{4,6}(?=\s)/)?.[0] ?? "";
  const street = c.street?.trim() ?? "";
  const number = street.match(/\s(\d+[a-zA-Z]?)$/)?.[1] ?? "";
  return {
    name: c.companyName || c.name,
    email: c.email ?? "",
    street: number ? street.slice(0, -number.length).trim() : street,
    number,
    postal,
    city: city.slice(postal.length).trim(),
    country: "",
    complement: c.addressComplement ?? "",
  };
}
export function RecipientDialog({
  version,
  customer,
  customers = [],
  address,
  labels: l,
  onChange,
  disabled,
}: {
  version: number;
  customer: OfferRecipient;
  customers?: readonly OfferRecipient[];
  address?: OfferAddress;
  labels: typeof offerLabels & typeof offerEditorLabels;
  onChange?: (value?: OfferAddress) => void;
  disabled: boolean;
}) {
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const stale = openedAt !== null && openedAt !== version;
  const [mode, setMode] = useState<"owner" | "search" | "manual">("owner");
  const [form, setForm] = useState<OfferAddress>(() => copy(customer));
  const [query, setQuery] = useState("");
  const [error, setError] = useState(false);
  const list = customers.filter((c) =>
    [c.name, c.companyName, c.email, c.city]
      .join(" ")
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  const selected = address
    ? customers.find((c) => {
        const saved = copy(c);
        return (Object.keys(saved) as (keyof OfferAddress)[]).every((k) => saved[k] === address[k]);
      })?.id
    : customer.id;
  const title = address?.name || customer.companyName || customer.name;
  return (
    <Dialog.Root
      open={openedAt !== null}
      onOpenChange={(next) => {
        if (next) {
          setForm(address ?? copy(customer));
          setMode(
            onChange && customers.length && selected ? "search" : address ? "manual" : "owner",
          );
          setQuery("");
          setError(false);
        }
        setOpenedAt(next ? version : null);
      }}
    >
      <Dialog.Trigger
        disabled={disabled}
        render={<Button className="max-w-full min-w-0 print:hidden" />}
      >
        <ContactRoundIcon />
        <span>{l.recipient}</span>
        <span className="hidden max-w-44 truncate text-muted-foreground md:inline">{title}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30 print:hidden" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[min(34rem,94vw)] -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-xl border border-border bg-card p-6 text-sm text-card-foreground shadow-lg print:hidden">
          <header className="flex items-center justify-between">
            <Dialog.Title className="text-lg font-semibold">{l.recipient}</Dialog.Title>
            <Dialog.Close render={<IconButton label={l.closeRecipient} variant="secondary" />}>
              <XIcon />
            </Dialog.Close>
          </header>
          {stale && (
            <p role="alert" className="text-destructive">
              {l.dialogConflict}
            </p>
          )}
          {onChange && (
            <div className="flex flex-wrap gap-1">
              {(["owner", "search", "manual"] as const).map((key) => (
                <Button
                  key={key}
                  disabled={stale || disabled}
                  variant={mode === key ? "primary" : "outline"}
                  aria-pressed={mode === key}
                  onClick={() => {
                    if (key === "owner") {
                      onChange(undefined);
                      setOpenedAt(null);
                      return;
                    }
                    setMode(key);
                    setError(false);
                  }}
                >
                  {key === "search" ? l.otherCustomer : l[key]}
                </Button>
              ))}
            </div>
          )}
          {mode === "search" ? (
            <div className="space-y-3">
              <label className="relative block">
                <SearchIcon className="absolute top-3 left-3 size-4" />
                <input
                  type="search"
                  aria-label={l.searchCustomer}
                  placeholder={l.searchCustomer}
                  className={inputClass + " ps-10"}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <output className="block text-xs text-muted-foreground">
                {list.length} / {customers.length}
              </output>
              <div className="max-h-[45vh] space-y-2 overflow-auto">
                {list.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    disabled={stale || disabled}
                    aria-pressed={selected === c.id}
                    className="flex w-full items-center gap-3 rounded-lg border border-border p-3 text-start hover:bg-accent aria-pressed:border-primary aria-pressed:bg-primary/5"
                    onClick={() => {
                      if (c.id === customer.id) {
                        onChange?.(undefined);
                        setOpenedAt(null);
                        return;
                      }
                      const result = addressSchema.safeParse(copy(c));
                      if (result.success) {
                        onChange?.(result.data);
                        setOpenedAt(null);
                        return;
                      }
                      setForm(copy(c));
                      setMode("manual");
                      setError(true);
                    }}
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full border border-border">
                      {(c.companyName || c.name)
                        .split(" ")
                        .slice(0, 2)
                        .map((v) => v[0])
                        .join("")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate">{c.companyName || c.name}</strong>
                      <span className="block truncate text-muted-foreground">
                        {c.email || c.city}
                      </span>
                    </span>
                    {c.id === selected && <CheckIcon className="size-4" />}
                  </button>
                ))}
                {!list.length && <Button onClick={() => setMode("manual")}>{l.manual}</Button>}
              </div>
            </div>
          ) : (
            <form
              className="grid grid-cols-2 gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!onChange || disabled || stale) return;
                const result = addressSchema.safeParse(form);
                if (mode === "manual" && !result.success) {
                  setError(true);
                  return;
                }
                onChange(mode === "owner" ? undefined : result.data);
                setOpenedAt(null);
              }}
            >
              {mode === "owner" ? (
                <div className="col-span-2 whitespace-pre-line">
                  {[...recipientAddressLines(customer), customer.email].join("\n")}
                </div>
              ) : (
                (
                  [
                    "name",
                    "street",
                    "number",
                    "postal",
                    "city",
                    "country",
                    "complement",
                    "email",
                  ] as const
                ).map((key) => {
                  const required = ["name", "street", "city"].includes(key);
                  return (
                    <label
                      key={key}
                      className={
                        ["name", "street", "email", "complement"].includes(key) ? "col-span-2" : ""
                      }
                    >
                      {l.addressFields[key]}
                      {required ? " *" : ""}
                      <input
                        type={key === "email" ? "email" : "text"}
                        required={required}
                        readOnly={!onChange}
                        value={form[key]}
                        className={inputClass}
                        onChange={(e) => {
                          setError(false);
                          setForm({ ...form, [key]: e.target.value });
                        }}
                      />
                    </label>
                  );
                })
              )}
              {mode === "manual" && !form.email && (
                <p className="col-span-2 text-xs text-muted-foreground">{l.emailHint}</p>
              )}
              {error && (
                <p role="alert" className="col-span-2">
                  {l.invalidAddress}
                </p>
              )}
              {onChange && (
                <Button
                  type="submit"
                  disabled={disabled || stale}
                  variant="primary"
                  className="col-span-2 justify-self-end"
                >
                  {l.applyRecipient}
                </Button>
              )}
            </form>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
