import { Temporal } from "temporal-polyfill";

import {
  entryVersion,
  monday,
  planEntry,
  weekBounds,
} from "@/components/plugins/time-tracking/model";
import type { TimeEntriesProps } from "@/components/plugins/time-tracking/time-entries";
import { CategoryError, categoryName } from "@/components/utils/named-category";
import { usePluginsPreview } from "@/showroom/plugins-preview";
import { savePreviewCategory } from "@/showroom/shared-categories";
import { timeFr } from "@/showroom/time-tracking-labels";

import { changeTimeData, usePreviewData, readPreviewData } from "./preview-category-data";
export { changeTimeData } from "./preview-category-data";
const zone = "Europe/Zurich";
export function useTimeEntriesPreview(id: string, viewerId: string, locale: string, date?: string) {
  const { projects, customers } = usePluginsPreview();
  const data = usePreviewData(),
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
  const categories = [...data.categories].sort((a, b) =>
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
    draftScope: id === viewerId ? "showroom:" + id : undefined,
    entries: entries.filter((e) => e.start < end && (e.end === null || e.end > from)),
    projects: [...options, ...data.trackingProjects],
    onCreateProject:
      id === viewerId
        ? async (name: string) => {
            const project = { id: crypto.randomUUID(), name, allowBillable: false };
            changeTimeData((d) => {
              d.trackingProjects.push(project);
            });
            return project;
          }
        : undefined,
    onCreateCategory:
      id === viewerId
        ? async (name: string) => {
            const category = await savePreviewCategory({
              name,
              nameLocale: locale,
              parentId: null,
            });
            return { id: category.id, name: categoryName(category, locale) };
          }
        : undefined,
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
            const current = readPreviewData();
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
  return { data, today, running, entryList };
}
