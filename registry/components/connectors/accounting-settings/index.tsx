import { CheckCircle2Icon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/buttons";
import {
  inputClass,
  type SettingsLocale,
  type SectionControls,
} from "@/components/plugins/settings";
import { labels as settingsLabels } from "@/components/plugins/settings/labels";
import { addressLines, type Company } from "@/components/plugins/settings/model";

import { labels } from "./labels";
import { paymentSchema, verifiedPayment, type ConfirmedPayment } from "./model";
export function AccountingSettings({
  company,
  payment,
  locale,
  controls,
  onSave,
}: {
  company: Company;
  payment: ConfirmedPayment | null;
  locale: SettingsLocale;
  controls: SectionControls;
  onSave: (data: ReturnType<typeof paymentSchema.parse>) => Promise<void>;
}) {
  const l = labels[locale],
    base = settingsLabels[locale];
  const [iban, setIban] = useState(payment?.iban ?? "");
  const [terms, setTerms] = useState(payment?.terms ?? "");
  const [checked, setChecked] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const verified = verifiedPayment(company, payment);
  const confirmed = verified && verified.iban === iban;
  return (
    <form
      aria-label={l.title}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmed && terms === verified?.terms) return;
        const parsed = paymentSchema.safeParse({
          iban,
          terms,
          confirmed: Boolean(confirmed || checked),
        });
        if (!parsed.success) {
          const badIban = parsed.error.issues.some((i) => i.path[0] === "iban");
          setInvalid(badIban);
          const field = e.currentTarget.querySelector(badIban ? "input" : "textarea");
          if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
            field.setCustomValidity(badIban ? l.invalid : base.invalid);
            field.reportValidity();
          }
          return;
        }
        void controls.save(async () => {
          await onSave(parsed.data);
          setIban(parsed.data.iban);
          setTerms(parsed.data.terms);
          setChecked(false);
        });
      }}
    >
      {controls.header}
      <fieldset className="space-y-5 text-sm" disabled={controls.pending}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
          <div>
            <h2 className="mb-2 font-sans font-semibold">{l.issuer}</h2>
            <p>{company.name}</p>
            <p className="whitespace-pre-line text-muted-foreground">
              {addressLines(company).join("\n")}
            </p>
          </div>
          <Button variant="link" type="button" onClick={controls.editCompany}>
            {base.company}
          </Button>
        </div>
        <label className="block text-muted-foreground">
          IBAN
          <input
            placeholder="—"
            autoComplete="off"
            className={inputClass}
            required
            maxLength={64}
            value={iban}
            aria-invalid={invalid}
            onChange={(e) => {
              e.currentTarget.setCustomValidity("");
              controls.dirty();
              setChecked(false);
              setInvalid(false);
              setIban(e.target.value);
            }}
          />
        </label>
        {invalid && (
          <p role="alert" className="text-destructive">
            {l.invalid}
          </p>
        )}
        <label className="block text-muted-foreground">
          {l.terms}
          <textarea
            placeholder="—"
            className={inputClass}
            required
            maxLength={5000}
            value={terms}
            onChange={(e) => {
              e.currentTarget.setCustomValidity("");
              controls.dirty();
              setTerms(e.target.value);
            }}
          />
        </label>
        {confirmed ? (
          <p className="flex items-center gap-2">
            <CheckCircle2Icon aria-hidden="true" className="size-4" />
            {l.confirmed}
          </p>
        ) : (
          <>
            {payment && <p className="font-medium text-destructive">{l.review}</p>}
            <label className="flex gap-2">
              <input
                required
                type="checkbox"
                checked={checked}
                onChange={(e) => {
                  e.currentTarget.setCustomValidity("");
                  controls.dirty();
                  setChecked(e.target.checked);
                }}
              />
              {l.check}
            </label>
          </>
        )}
        {!controls.header && (
          <Button
            type="submit"
            disabled={
              controls.pending ||
              !terms.trim() ||
              !iban.trim() ||
              Boolean(confirmed && terms === verified?.terms)
            }
          >
            {base.save}
          </Button>
        )}
      </fieldset>
    </form>
  );
}
