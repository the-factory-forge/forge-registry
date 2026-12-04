import { useSyncExternalStore } from "react";
import { Temporal } from "temporal-polyfill";

import type { VacationRequest } from "@/components/plugins/time-tracking/leave/model";
import {
  entryVersion,
  monday,
  planEntry,
  weekBounds,
  type TimeEntry,
} from "@/components/plugins/time-tracking/model";
import type { TimeEntriesProps } from "@/components/plugins/time-tracking/time-entries";
import { CategoryError, categoryName, type NamedCategory } from "@/components/utils/named-category";
import { usePluginsPreview } from "@/showroom/plugins-preview";
import { timeFr } from "@/showroom/time-tracking-labels";
const sampleCategories: NamedCategory[] = [
  {
    id: "8358328c-e894-4c88-8ab2-304ce8dfdd81",
    name: "Client work",
    translations: { fr: "Travail client" },
    parentId: null,
    version: 1,
  },
  {
    id: "a4ecf4a1-aca3-4b10-9dd9-223016d23777",
    name: "Planning",
    translations: { fr: "Planification" },
    parentId: "8358328c-e894-4c88-8ab2-304ce8dfdd81",
    version: 1,
  },
];
interface Demo {
  categories: NamedCategory[];
  entries: (TimeEntry & { employeeId: string })[];
  targets: { employeeId: string; week: string; single: boolean; minutes: number }[];
  requests: VacationRequest[];
  allowances: Record<string, number>;
  holidays: { date: string; name: string }[];
}
const key = "forge-demo-time-v1",
  zone = "Europe/Zurich";
const empty: Demo = {
  categories: sampleCategories,
  entries: [],
  targets: [],
  requests: [],
  allowances: {},
  holidays: [],
};
// Seed only a new showroom session. Existing browser records are authoritative.
let initialSnapshot: string | undefined;
function read() {
  const saved = localStorage.getItem(key);
  if (saved !== null) return saved;
  if (initialSnapshot === undefined) {
    const hour = 3600000;
    const anchor = Math.floor(Date.now() / hour) * hour;
    const entries = [0, 4, 25, 48, 196, 360, 510, 720, 1000, 1300, 1650].map((offset, i) => {
      const billable = i % 3 !== 1;
      const end = anchor - offset * hour;
      return {
        id: "sample-time-" + i,
        employeeId: i === 3 ? "user" : i < 4 ? "manager" : "admin",
        projectId: billable ? "website" : "team-meetings",
        taskName: billable ? (i % 2 ? "Design review" : "Homepage updates") : "Weekly planning",
        billable,
        start: end - (1 + (i % 3)) * hour,
        end,
      };
    });
    initialSnapshot = JSON.stringify({ ...empty, entries });
  }
  return initialSnapshot;
}
const parse = (raw: string): Demo =>
  raw ? { ...structuredClone(empty), ...JSON.parse(raw) } : structuredClone(empty);
export function changeTimeData<T>(write: (data: Demo) => T) {
  const data = parse(read());
  const result = write(data);
  localStorage.setItem(key, JSON.stringify(data));
  window.dispatchEvent(new Event("forge-time-change"));
  return result;
}
function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener("forge-time-change", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("forge-time-change", fn);
  };
}
export function useTimeEntriesPreview(id: string, viewerId: string, locale: string, date?: string) {
  const { projects, customers } = usePluginsPreview();
  const raw = useSyncExternalStore(subscribe, read, () => "");
  const data = parse(raw),
    today = Temporal.Now.plainDateISO(zone).toString(),
    week = monday(date ?? today);
  const [from, end] = weekBounds(week, zone);
  const entries = data.entries.filter((e) => e.employeeId === id).sort((a, b) => a.start - b.start);
  const running = entries.find((e) => e.end === null) ?? null;
  const options = projects.map((project) => {
    const owner = customers.find((c) => c.id === project.ownerId);
    return {
      id: project.id,
      name: project.name,
      customer: owner?.companyName ?? owner?.name ?? project.ownerId,
      allowBillable: project.ownerId !== "company",
    };
  });
  const categories = data.categories.toSorted((a, b) =>
    categoryName(a, locale).localeCompare(categoryName(b, locale), locale),
  );
  const optionsByCategory = categories.map((c) => {
    const parent = categories.find((p) => p.id === c.parentId);
    return {
      id: c.id,
      name: (parent ? categoryName(parent, locale) + " / " : "") + categoryName(c, locale),
    };
  });
  const entryList = {
    entries: entries.filter((e) => e.start < end && (e.end === null || e.end > from)),
    projects: options,
    categories: optionsByCategory,
    zone,
    week,
    locale,
    labels: locale === "fr" ? timeFr : undefined,
    onDelete:
      id === viewerId
        ? async (entry) => {
            changeTimeData((d) => {
              const current = d.entries.find((e) => e.id === entry.id && e.employeeId === id);
              if (!current || current.end === null || entryVersion(current) !== entryVersion(entry))
                throw new Error("STALE_ENTRY");
              d.entries = d.entries.filter((e) => e.id !== entry.id);
            });
          }
        : undefined,
    onSave:
      id === viewerId
        ? async (input, token) => {
            const current = parse(read());
            if (input.categoryId && !current.categories.some((c) => c.id === input.categoryId))
              throw new CategoryError("INVALID");
            const result = planEntry(
              current.entries.filter((e) => e.employeeId === id),
              input,
              Date.now(),
              token,
            );
            if (!result.saved) return result;
            changeTimeData((d) => {
              d.entries = d.entries.filter((e) => !result.remove.includes(e.id));
              d.entries.push(
                ...result.replacements.map((e) => ({
                  ...e,
                  id: e.id ?? crypto.randomUUID(),
                  employeeId: id,
                })),
              );
            });
            return { saved: true };
          }
        : undefined,
  } satisfies TimeEntriesProps;
  return { data, today, categories, running, entryList };
}
