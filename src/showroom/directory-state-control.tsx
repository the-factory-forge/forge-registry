"use client";

import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { useId } from "react";

import { buttonStyles } from "@/components/buttons";
import { cn } from "@/components/utils/cn";

const directoryStates = [
  {
    value: "ready",
    label: "Ready",
    pressedClass: "data-pressed:bg-status-success data-pressed:text-status-success-foreground",
  },
  {
    value: "loading",
    label: "Loading",
    pressedClass: "data-pressed:bg-status-pending data-pressed:text-status-pending-foreground",
  },
  {
    value: "error",
    label: "Error",
    pressedClass: "data-pressed:bg-status-canceled data-pressed:text-status-canceled-foreground",
  },
  {
    value: "empty",
    label: "Empty",
    pressedClass:
      "data-pressed:bg-status-not-started data-pressed:text-status-not-started-foreground",
  },
];

export function DirectoryStateControl({
  label = "Directory state",
  value,
  onChange,
  includeEmpty = false,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  includeEmpty?: boolean;
}) {
  const labelId = `factory-directory-state-${useId()}`;
  const states = directoryStates.filter(({ value }) => includeEmpty || value !== "empty");
  return (
    <div className="grid gap-2">
      <span id={labelId}>{label}</span>
      <ToggleGroup
        aria-labelledby={labelId}
        value={[value]}
        onValueChange={([next]) => {
          if (next) onChange(next);
        }}
        className="flex gap-1"
      >
        {states.map(({ value, label: stateLabel, pressedClass }) => (
          <Toggle
            key={value}
            value={value}
            className={cn(
              buttonStyles(),
              "flex-1 px-1.5 whitespace-nowrap data-pressed:border-current data-pressed:font-semibold",
              pressedClass,
            )}
          >
            {stateLabel}
          </Toggle>
        ))}
      </ToggleGroup>
    </div>
  );
}
