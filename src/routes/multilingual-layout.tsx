import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { MultilingualLayout } from "@/components/layouts/multilingual-layout";
import { LivePreview } from "@/showroom/live-preview";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const locales = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
  { code: "de", name: "Deutsch" },
];
const language = z
  .string()
  .refine((code) => locales.some((locale) => locale.code === code))
  .optional()
  .catch(undefined);
const headingId = "factory-multilingual-layout-title";
const fieldClass =
  "min-h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-base font-normal focus-visible:outline-2 focus-visible:outline-ring md:text-sm";

function MultilingualExample() {
  const { active = locales[0].code, pinned } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [drafts, setDrafts] = useState<Record<string, { title: string; description: string }>>({
    en: {
      title: "Linen notebook",
      description: "A pocket notebook with a linen cover and 80 blank pages.",
    },
    fr: {
      title: "Carnet en lin",
      description: "Un carnet de poche avec une couverture en lin et 80 pages blanches.",
    },
    de: {
      title: "Notizbuch aus Leinen",
      description: "Ein Taschennotizbuch mit Leineneinband und 80 leeren Seiten.",
    },
  });

  return (
    <ShowroomPreview>
      <ShowroomIntro title="Multilingual layout" headingId={headingId}>
        Pin the active language to open the next translation alongside it. Select the pinned
        language again to unpin it.
      </ShowroomIntro>
      <LivePreview
        labelledBy={headingId}
        title="Multilingual layout"
        item="@forge/multilingual-layout"
      >
        <MultilingualLayout
          className="p-4 sm:p-8"
          locales={locales}
          value={{ active, pinned }}
          onValueChange={(next) =>
            void navigate({
              search: (previous) => ({
                ...previous,
                active: next.active === locales[0].code ? undefined : next.active,
                pinned: next.pinned,
              }),
              hash: true,
              resetScroll: false,
            })
          }
        >
          {(code) => (
            <div className="grid gap-4">
              {(["title", "description"] as const).map((field) => {
                const Field = field === "title" ? "input" : "textarea";
                return (
                  <label key={field} className="grid min-w-0 gap-1.5 text-sm font-medium">
                    <span className="flex items-center gap-2">
                      {field === "title" ? "Title" : "Description"}
                      <span className="rounded bg-secondary px-1.5 text-xs font-medium text-secondary-foreground">
                        {code}
                      </span>
                    </span>
                    <Field
                      lang={code}
                      rows={field === "description" ? 5 : undefined}
                      value={drafts[code][field]}
                      onChange={(event) => {
                        const text = event.target.value;
                        setDrafts((current) => ({
                          ...current,
                          [code]: { ...current[code], [field]: text },
                        }));
                      }}
                      className={fieldClass}
                    />
                  </label>
                );
              })}
            </div>
          )}
        </MultilingualLayout>
      </LivePreview>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/multilingual-layout")({
  validateSearch: z.object({ active: language, pinned: language }),
  head: () =>
    showroomHead({
      title: "Multilingual layout",
      description: "Pin one language and edit another translation beside it.",
      path: "/multilingual-layout",
    }),
  component: MultilingualExample,
});
