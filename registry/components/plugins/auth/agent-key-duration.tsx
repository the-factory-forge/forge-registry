"use client";
import { useId } from "react";

import { NativeSelect } from "@/components/native-select";
import { accountInputClass } from "@/components/plugins/auth/account-styles";

export function AgentKeyDuration({
  value,
  onChange,
  disabled,
  labels = { duration: "Access duration", hour: "1 hour", day: "1 day" },
}: {
  value: 1 | 24;
  onChange: (hours: 1 | 24) => void;
  disabled?: boolean;
  labels?: { duration: string; hour: string; day: string };
}) {
  const id = `factory-agent-key-duration-${useId()}`;
  return (
    <div className="max-w-xs space-y-2">
      <label htmlFor={id} className="font-medium">
        {labels.duration}
      </label>
      <NativeSelect
        id={id}
        className={accountInputClass}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.value === "24" ? 24 : 1)}
      >
        <option value={1}>{labels.hour}</option>
        <option value={24}>{labels.day}</option>
      </NativeSelect>
    </div>
  );
}
