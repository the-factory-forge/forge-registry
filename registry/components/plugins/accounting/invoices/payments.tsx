"use client";
import { CheckIcon, PencilIcon, PlusIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button, IconButton } from "@/components/buttons";
import type { InvoiceLabels } from "@/components/plugins/accounting/invoices/labels";
import {
  invoiceBalance,
  invoicePaymentSchema,
  type Invoice,
  type InvoicePaymentInput,
} from "@/components/plugins/accounting/invoices/model";
import { scaled } from "@/components/plugins/accounting/line-draft";
import { moneyFormatter } from "@/components/plugins/accounting/pricing";
import { Feedback, inputClass, useCustomerAction } from "@/components/plugins/customers/ui";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { destructiveActionClass } from "@/components/utils/destructive-action";
export interface PaymentActions {
  onSavePayment?: (version: number, id: string | null, input: InvoicePaymentInput) => Promise<void>;
  onRemovePayment?: (version: number, id: string) => Promise<void>;
}
function focusDate(input: HTMLInputElement | null) {
  input?.focus();
}

export function InvoicePayments({
  invoice,
  today,
  locale,
  labels: l,
  onSavePayment,
  onRemovePayment,
}: PaymentActions & { invoice: Invoice; today: string; locale: string; labels: InvoiceLabels }) {
  const [draft, setDraft] = useState<{
    id: string | null;
    version: number;
    date: string;
    amount: string;
  } | null>(null);
  const editingPayment = invoice.payments.find((payment) => payment.id === draft?.id);
  const form = onSavePayment && (!draft?.id || editingPayment) ? draft : null;
  const triggerContainer = useRef<HTMLElement | null>(null);
  const [invalid, setInvalid] = useState(false);
  const { format, digits } = moneyFormatter(invoice.currency, locale);
  const pristine =
    !!(form && editingPayment) &&
    form.date === editingPayment.date &&
    scaled(form.amount, digits) === editingPayment.amountMinor;
  const action = useCustomerAction(l.failed, invoice.id);
  const { outstanding } = invoiceBalance(invoice);
  const deletion = useRecordDeletion({
    items: invoice.payments,
    scope: invoice.id,
    getName: (p) => format(p.amountMinor),
    onDelete: onRemovePayment ? (id) => onRemovePayment(invoice.version, id) : undefined,
    label: l.removePayment,
    labels: {
      ...l,
      deleteDescription: (name) => l.confirmRemovePayment(name),
      deleted: l.paymentRemoved,
      actionError: l.failed,
      pending: l.deleting,
    },
    disabled: action.pending || !!form,
  });
  const disabled = action.pending || deletion.pending;
  useEffect(() => {
    if (form || disabled) return;
    triggerContainer.current?.querySelector<HTMLButtonElement>("button:enabled")?.focus();
    triggerContainer.current = null;
  }, [form, disabled]);

  function open(trigger: HTMLButtonElement, id: string | null, date: string, amount: number) {
    triggerContainer.current = id === null ? trigger.parentElement : trigger.closest("li");
    setInvalid(false);
    setDraft({
      id,
      version: invoice.version,
      date,
      amount: (amount / 10 ** digits).toFixed(digits),
    });
  }
  function cancel() {
    setDraft(null);
    setInvalid(false);
  }

  const editor = form && onSavePayment && (
    <form
      className="flex w-full flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled || pristine) return;
        const data = invoicePaymentSchema.safeParse({
          date: form.date,
          amountMinor: scaled(form.amount, digits),
        });
        const available = outstanding + (editingPayment?.amountMinor ?? 0);
        if (!data.success || data.data.amountMinor > available) {
          setInvalid(true);
          return;
        }
        setInvalid(false);
        void action.run(
          () => onSavePayment(form.version, form.id, data.data),
          l.updated,
          () => setDraft(null),
        );
      }}
    >
      <label className="grid w-44 max-w-full gap-1">
        {l.paymentDate}
        <input
          className={inputClass}
          required
          ref={focusDate}
          type="date"
          value={form.date}
          disabled={disabled}
          onChange={(e) => setDraft({ ...form, date: e.target.value })}
        />
      </label>
      <div className="ms-auto flex max-w-full min-w-0 items-end gap-2">
        <label className="grid w-32 min-w-0 gap-1 text-end">
          {l.amount}
          <input
            className={`${inputClass} text-end tabular-nums`}
            required
            inputMode="decimal"
            value={form.amount}
            disabled={disabled}
            onChange={(e) => setDraft({ ...form, amount: e.target.value })}
          />
        </label>
        <IconButton
          type="submit"
          label={l.saveChanges}
          className="text-primary hover:text-primary"
          disabled={disabled || pristine}
        >
          <CheckIcon aria-hidden="true" />
        </IconButton>
        <IconButton label={l.cancel} disabled={disabled} onClick={cancel}>
          <XIcon aria-hidden="true" />
        </IconButton>
      </div>
    </form>
  );

  return (
    <section className="space-y-3" aria-label={l.payments}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{l.payments}</h2>
        {onSavePayment && (
          <Button
            variant="secondary"
            aria-label={l.addPayment}
            disabled={disabled || !!form || outstanding <= 0}
            onClick={(e) => open(e.currentTarget, null, today, outstanding)}
          >
            <PlusIcon aria-hidden="true" />
            {l.payment}
          </Button>
        )}
      </div>
      {deletion.items.length || form?.id === null ? (
        <ul className="divide-y divide-border">
          {deletion.items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
              {form?.id === p.id ? (
                editor
              ) : (
                <>
                  <time dateTime={p.date}>{p.date}</time>
                  <span className="ms-auto tabular-nums">{format(p.amountMinor)}</span>
                  {onSavePayment && (
                    <IconButton
                      label={l.editPayment}
                      disabled={disabled || !!form}
                      onClick={(e) => open(e.currentTarget, p.id, p.date, p.amountMinor)}
                    >
                      <PencilIcon />
                    </IconButton>
                  )}
                  {onRemovePayment && (
                    <RecordDeleteButton
                      label={l.removePayment}
                      disabled={disabled || !!form}
                      className={destructiveActionClass}
                      onClick={(e) => deletion.open(p.id, e.currentTarget)}
                    />
                  )}
                </>
              )}
            </li>
          ))}
          {form?.id === null && <li className="py-2">{editor}</li>}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{l.noPayments}</p>
      )}
      <Feedback feedback={invalid ? { error: true, message: l.paymentError } : action.feedback} />
      {deletion.dialog}
    </section>
  );
}
