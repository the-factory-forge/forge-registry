import { useSyncExternalStore } from "react";
import { z } from "zod";

import { entryDetails, entryInput } from "@/components/plugins/time-tracking/model";

export const timeDraftSchema = entryDetails.required().extend({
  projectId: entryInput.shape.projectId,
});
export type TimeEntryDraft = z.infer<typeof timeDraftSchema>;
export const storedTimeDraftSchema = z.object({
  draft: timeDraftSchema,
  paused: z.number().min(0).nullable().default(null),
});
export const manualTimeDraftSchema = entryDetails.required().extend({
  id: z.string().max(250),
  from: z.string().max(20),
  until: z.string().max(20),
  startDate: z.string().max(20),
  endDate: z.string().max(20),
  original: entryInput.shape.original,
});
export function timeDraftKey(scope: string | undefined, entry: string) {
  return scope ? "forge:time-tracking:draft:" + encodeURIComponent(scope) + ":" + entry : undefined;
}
export function readTimeDraft<T>(key: string | undefined, schema: z.ZodType<T>): T | undefined {
  if (!key) return;
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw.length > 16000) return;
    const result = schema.safeParse(JSON.parse(raw));
    return result.success ? result.data : undefined;
  } catch {
    return;
  }
}
export function writeTimeDraft(key: string | undefined, value: unknown): boolean {
  if (!key) return true;
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const subscribeClient = () => () => {};
export function useTimeDraftReady() {
  return useSyncExternalStore(
    subscribeClient,
    () => true,
    () => false,
  );
}
