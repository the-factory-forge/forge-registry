"use client";

import { ChevronDownIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

export interface WorkflowStep {
  id: string;
  title: ReactNode;
  status?: ReactNode;
  content: ReactNode | ((advance: () => void) => ReactNode);
}

export interface WorkflowStepsProps {
  steps: readonly WorkflowStep[];
  openStepIds?: string[];
  onOpenStepIdsChange?: (ids: string[]) => void;
}

export function WorkflowSteps({ steps, openStepIds, onOpenStepIdsChange }: WorkflowStepsProps) {
  const prefix = `factory-workflow-step-${useId()}`;
  const [localIds, setLocalIds] = useState<string[]>();
  const openIds = openStepIds ?? localIds ?? steps.slice(0, 1).map((step) => step.id);

  function changeOpen(ids: string[]) {
    if (openStepIds === undefined) setLocalIds(ids);
    onOpenStepIdsChange?.(ids);
  }

  function advance(index: number) {
    const next = steps[index + 1];
    if (!next) return;
    changeOpen([next.id]);
    document.getElementById(`${prefix}-${index + 1}`)?.focus();
  }

  return (
    <ol className="space-y-3">
      {steps.map((step, index) => {
        const id = `${prefix}-${index}`;
        const open = openIds.includes(step.id);
        return (
          <li key={step.id}>
            <details
              open={open}
              className="group/step rounded-xl border border-border bg-card text-card-foreground open:border-primary/40"
            >
              <summary
                id={id}
                aria-labelledby={`${id}-title`}
                aria-describedby={step.status == null ? undefined : `${id}-status`}
                className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-4 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden"
                onClick={(event) => {
                  // Controlled hosts decide whether a requested disclosure change takes effect.
                  event.preventDefault();
                  changeOpen(
                    open ? openIds.filter((value) => value !== step.id) : [...openIds, step.id],
                  );
                }}
              >
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-foreground tabular-nums group-open/step:bg-primary group-open/step:text-primary-foreground"
                >
                  {index + 1}
                </span>
                <span id={`${id}-title`} className="min-w-0 flex-1 font-semibold wrap-anywhere">
                  {step.title}
                </span>
                {step.status != null && (
                  <span
                    id={`${id}-status`}
                    aria-live="polite"
                    className="max-w-[45%] min-w-0 text-end text-xs wrap-anywhere text-muted-foreground"
                  >
                    {step.status}
                  </span>
                )}
                <ChevronDownIcon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground group-open/step:rotate-180"
                />
              </summary>
              <section
                aria-labelledby={`${id}-title`}
                className="border-t border-border px-4 py-5 sm:px-6"
              >
                {typeof step.content === "function"
                  ? step.content(() => advance(index))
                  : step.content}
              </section>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
