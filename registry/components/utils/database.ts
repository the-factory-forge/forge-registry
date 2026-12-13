import { sql, type SQLWrapper } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";

export const directoryQuerySchema = z.object({
  search: z.string().trim().max(250).default(""),
  pageSize: z.number().int().min(1).max(100).default(50),
  cursor: z
    .string()
    .regex(/^(0|[1-9]\d*)$/)
    .max(16)
    .transform(Number)
    .pipe(
      z
        .number()
        .int()
        .min(0)
        .max(Number.MAX_SAFE_INTEGER - 101),
    )
    .default(0),
});
export type DirectoryQuery = z.input<typeof directoryQuerySchema>;

/** Server-only query contract; accepts hosts with additional tables and relations. */
export type DatabaseTransaction = Pick<LibSQLDatabase, "select" | "insert" | "update" | "delete">;
export interface PluginDatabase extends DatabaseTransaction {
  transaction<T>(action: (tx: DatabaseTransaction) => Promise<T>): Promise<T>;
}

export const pluginLocks = sqliteTable("forge_plugin_lock", {
  key: text("key").primaryKey(),
});

/** SQL LIKE metacharacters remain literal search text. */
export const containsPattern = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

/** SQLite LIKE needs an explicit escape character for literal %, _ and backslash. */
export function matchesPattern(column: SQLWrapper, pattern: string) {
  return sql`${column} like ${pattern} escape '\\'`;
}

/** Match one ID by value, including IDs containing SQL wildcard characters. */
export function includesId(column: SQLWrapper, id: string) {
  return sql`exists(select 1 from json_each(${column}) where value = ${id})`;
}

/** Unwrap Drizzle and retain libSQL's extended SQLite constraint code. */
export function databaseErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return;
  if ("extendedCode" in error && typeof error.extendedCode === "string") {
    // SQLite reports ON DELETE RESTRICT through an internal trigger.
    if (
      error.extendedCode === "SQLITE_CONSTRAINT_TRIGGER" &&
      error instanceof Error &&
      error.message.includes("FOREIGN KEY constraint failed")
    )
      return "SQLITE_CONSTRAINT_FOREIGNKEY";
    if (
      error.extendedCode === "SQLITE_ERROR" &&
      error instanceof Error &&
      error.message.includes("no such table:")
    )
      return "NO_SUCH_TABLE";
    return error.extendedCode;
  }
  if (error instanceof Error && error.cause) return databaseErrorCode(error.cause);
  if ("code" in error && typeof error.code === "string") return error.code;
}

export function isUniqueViolation(error: unknown) {
  const code = databaseErrorCode(error);
  return code === "SQLITE_CONSTRAINT_UNIQUE" || code === "SQLITE_CONSTRAINT_PRIMARYKEY";
}

/** libSQL starts write transactions with BEGIN IMMEDIATE. This first write also
 * acquires the SQLite writer lock for callers using deferred transactions. */
export async function lockPlugin(tx: DatabaseTransaction, key: string) {
  await tx.insert(pluginLocks).values({ key }).onConflictDoNothing();
}
