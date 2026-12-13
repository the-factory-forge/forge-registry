import { z } from "zod";

export interface ReportVersion {
  readonly number: number;
  readonly draftRevision: number;
  readonly text: string;
  readonly approved: boolean;
}

export interface ReportState {
  readonly revision: number;
  readonly draftRevision: number;
  readonly draft: string;
  /** Oldest first. Each version keeps the exact text reviewed. */
  readonly versions: readonly ReportVersion[];
}

export const reportChangeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("saveDraft"), text: z.string() }),
  z.object({ type: z.literal("createVersion") }),
  z.object({ type: z.literal("approveVersion"), version: z.int().positive() }),
]);

export const reportWriteSchema = z.object({
  change: reportChangeSchema,
  expectedRevision: z.int().nonnegative(),
});

export type ReportChange = z.infer<typeof reportChangeSchema>;

export function emptyReport(): ReportState {
  return { revision: 0, draftRevision: 0, draft: "", versions: [] };
}

export function currentReportVersion(report: ReportState) {
  const latest = report.versions.at(-1);
  return latest?.draftRevision === report.draftRevision ? latest : undefined;
}

/** Apply inside a host-authorized write that atomically compares the stored revision. */
export function applyReportChange(
  report: ReportState,
  input: ReportChange,
  expectedRevision: number,
): ReportState {
  const { change } = reportWriteSchema.parse({ change: input, expectedRevision });
  if (expectedRevision !== report.revision) throw new Error("REPORT_CONFLICT");
  const revision = report.revision + 1;
  switch (change.type) {
    case "saveDraft":
      if (change.text === report.draft) return report;
      return { ...report, revision, draftRevision: revision, draft: change.text };
    case "createVersion": {
      if (!report.draft.trim()) throw new Error("EMPTY_DRAFT");
      if (currentReportVersion(report)) throw new Error("VERSION_EXISTS");
      const version = {
        number: (report.versions.at(-1)?.number ?? 0) + 1,
        draftRevision: report.draftRevision,
        text: report.draft,
        approved: false,
      };
      return { ...report, revision, versions: [...report.versions, version] };
    }
    case "approveVersion": {
      const current = currentReportVersion(report);
      if (!current || change.version !== current.number) throw new Error("VERSION_CHANGED");
      if (current.approved) return report;
      return {
        ...report,
        revision,
        versions: [...report.versions.slice(0, -1), { ...current, approved: true }],
      };
    }
  }
}
