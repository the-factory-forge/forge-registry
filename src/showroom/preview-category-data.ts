import { useMemo, useSyncExternalStore } from "react";

import { productCategorySelection } from "@/components/plugins/products/model";
import type { TimeProject } from "@/components/plugins/time-tracking/entry-bar";
import type { VacationRequest } from "@/components/plugins/time-tracking/leave/model";
import type { TimeEntry } from "@/components/plugins/time-tracking/model";
import {
  planCategoryImport,
  unorderedCategoryPosition,
  type NamedCategory,
} from "@/components/utils/named-category";

import { sampleBlogCategories } from "./blogs/blogs-categories";
import { sampleCategories as productCategories } from "./products/products-samples";

const timeCategories: NamedCategory[] = [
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
  /** IDs used by the in-memory samples when a new browser document is opened. */
  sampleCategoryIds?: Record<string, string | null>;
  categories: NamedCategory[];
  trackingProjects: TimeProject[];
  entries: (TimeEntry & { employeeId: string })[];
  targets: { employeeId: string; week: string; single: boolean; minutes: number }[];
  requests: VacationRequest[];
  allowances: Record<string, number>;
  holidays: { date: string; name: string }[];
}
const key = "forge-demo-time-v1",
  event = "forge-time-change";
const empty: Demo = {
  categories: timeCategories,
  trackingProjects: [],
  entries: [],
  targets: [],
  requests: [],
  allowances: {},
  holidays: [],
};
// When browser storage is blocked, keep edits for the lifetime of this page.
let memorySnapshot: string | undefined;
function loadSnapshot() {
  if (memorySnapshot !== undefined) return memorySnapshot;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function saveSnapshot(snapshot: string) {
  try {
    localStorage.setItem(key, snapshot);
    memorySnapshot = undefined;
  } catch {
    memorySnapshot = snapshot;
  }
}

// Seed only a new showroom session. Existing browser records are authoritative.
let initialSnapshot: string | undefined;
function read() {
  const saved = loadSnapshot();
  if (saved !== null) {
    const snapshot: Demo = JSON.parse(saved);
    if (snapshot.sampleCategoryIds && !snapshot.entries?.some((entry) => "categoryIds" in entry))
      return saved;
    const data = parse(saved);
    for (const entry of data.entries) {
      if ("categoryIds" in entry && Array.isArray(entry.categoryIds)) {
        entry.categoryId =
          entry.categoryIds
            .filter((id): id is string => typeof id === "string")
            .sort((a, b) => a.localeCompare(b))[0] ?? null;
        delete entry.categoryIds;
      }
    }
    const migrated = JSON.stringify(data);
    saveSnapshot(migrated);
    return migrated;
  }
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
const blogCategories: NamedCategory[] = sampleBlogCategories.map(
  ({ translations, ...category }) => ({
    ...category,
    name: translations.en.name,
    nameLocale: "en",
    translations: Object.fromEntries(
      Object.entries(translations)
        .filter(([locale]) => locale !== "en")
        .map(([locale, text]) => [locale, text.name]),
    ),
    slugs: Object.fromEntries(
      Object.entries(translations).map(([locale, text]) => [locale, text.slug]),
    ),
  }),
);
function parse(raw: string): Demo {
  const data: Demo = { ...structuredClone(empty), ...(raw && JSON.parse(raw)) };
  if (!data.sampleCategoryIds) {
    const products = planCategoryImport(data.categories, productCategories, new Map());
    data.categories.push(...products.inserted);
    const blogs = planCategoryImport(data.categories, blogCategories, new Map());
    data.categories.push(...blogs.inserted);
    data.sampleCategoryIds = Object.fromEntries([...products.mapping, ...blogs.mapping]);
  }
  data.categories.sort(
    (a, b) => (a.position ?? unorderedCategoryPosition) - (b.position ?? unorderedCategoryPosition),
  );
  return data;
}
export const serverPreviewData = () => parse("");
export function readPreviewData() {
  return parse(typeof window === "undefined" ? "" : read());
}
export function usePreviewData() {
  const raw = useSyncExternalStore(subscribePreviewData, read, () => "");
  return useMemo(() => parse(raw), [raw]);
}
export function sampleSelection(ids: string[], data: Demo) {
  const mapped = ids.flatMap((id) => {
    const current = data.sampleCategoryIds?.[id];
    return current === null ? [] : [current ?? id];
  });
  return productCategorySelection(mapped, data.categories);
}
export function changeTimeData<T>(write: (data: Demo) => T) {
  const data = parse(read());
  const result = write(data);
  saveSnapshot(JSON.stringify(data));
  window.dispatchEvent(new Event(event));
  return result;
}
export function subscribePreviewData(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener(event, fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener(event, fn);
  };
}
