import { useState } from "react";

import { Button } from "@/components/buttons";
import type { ReportDraftField } from "@/components/plugins/reports";
import { StatusDot } from "@/components/status";
import type { Locale } from "@/lib/i18n/config";
import { ReportAudioNotes } from "@/showroom/reports/audio-notes";

const copy = {
  en: {
    group: "Report sections",
    sections: ["Overview", "Findings", "Next steps"],
    filled: "Has text",
    empty: "Empty",
  },
  fr: {
    group: "Sections du rapport",
    sections: ["Vue d’ensemble", "Constats", "Prochaines étapes"],
    filled: "Avec texte",
    empty: "Vide",
  },
};

function reportText(sections: string[], language: Locale) {
  if (sections.every((text) => !text.trim())) return sections.join("");
  return sections
    .map((text, index) => text && `${copy[language].sections[index]}\n${text}`)
    .filter(Boolean)
    .join("\n\n");
}

export function SectionedEditor({ field, locale }: { field: ReportDraftField; locale: Locale }) {
  const [active, setActive] = useState(0);
  const [draft, setDraft] = useState({ language: locale, parts: ["", "", ""], text: "" });
  const labels = copy[locale];
  // Preserve arbitrary plain text supplied by the host without parsing its headings.
  const parts = draft.text === field.value ? draft.parts : [field.value, "", ""];

  function updateSection(text: string) {
    if (field.readOnly || field.disabled) return;
    const next = parts.map((part, index) => (index === active ? text : part));
    // Keep document headings in the draft's language when the interface language changes.
    const language = field.value ? draft.language : locale;
    const rendered = reportText(next, language);
    setDraft({ language, parts: next, text: rendered });
    field.onChange(rendered);
  }

  return (
    <div className="@container/report-editor space-y-4">
      <ReportAudioNotes locale={locale} readOnly={field.readOnly} disabled={field.disabled} />
      <div className="grid gap-4 @min-[34rem]/report-editor:grid-cols-[minmax(12rem,1fr)_minmax(0,2.5fr)]">
        <fieldset className="min-w-0 self-start rounded-lg bg-secondary/40 p-2">
          <legend className="sr-only">{labels.group}</legend>
          <div className="grid gap-1">
            {labels.sections.map((title, index) => {
              const number = index + 1;
              const filled = !!parts[index].trim();
              const statusId = `${field.id}-section-${index}-status`;
              return (
                <Button
                  key={index}
                  variant="secondary"
                  aria-label={`${number} ${title}`}
                  aria-pressed={active === index}
                  aria-controls={field.id}
                  aria-describedby={statusId}
                  onClick={() => setActive(index)}
                  className="min-h-10 w-full text-start aria-pressed:bg-primary/10 aria-pressed:font-semibold aria-pressed:text-primary"
                >
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {number}
                  </span>
                  <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
                  <span id={statusId} className="inline-flex shrink-0">
                    <StatusDot
                      tone="neutral"
                      label={filled ? labels.filled : labels.empty}
                      className={
                        filled
                          ? "size-2 text-primary"
                          : "size-2 border border-current bg-transparent"
                      }
                    />
                  </span>
                </Button>
              );
            })}
          </div>
        </fieldset>
        <div className="min-w-0 space-y-2">
          <label htmlFor={field.id} className="block text-sm font-semibold">
            {labels.sections[active]}
          </label>
          <textarea
            id={field.id}
            readOnly={field.readOnly}
            disabled={field.disabled}
            value={parts[active]}
            onChange={(event) => updateSection(event.target.value)}
            rows={7}
            className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-ring md:text-sm"
          />
        </div>
      </div>
    </div>
  );
}
