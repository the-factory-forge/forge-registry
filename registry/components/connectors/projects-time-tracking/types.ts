export type ProjectTimeChoice =
  | { action: "delete"; count: number }
  | { action: "transfer"; count: number; targetId: string };

export interface ProjectTimeDeletionDetails {
  count: number;
  canManage: boolean;
  targets: readonly { id: string; name: string }[];
}

export type ProjectTimeDeletionResult = "deleted" | "changed" | "forbidden" | "invalid-target";

export interface ProjectTimeDeletionClient {
  details(projectId: string): Promise<ProjectTimeDeletionDetails | null>;
  remove(projectId: string, choice?: ProjectTimeChoice): Promise<ProjectTimeDeletionResult>;
}
