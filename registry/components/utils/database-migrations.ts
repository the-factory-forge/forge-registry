import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { readMigrationFiles, type MigrationConfig } from "drizzle-orm/migrator";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Host startup preflight; inspects the existing journal without applying migrations. */
export async function assertMigrationsApplied(
  db: Pick<LibSQLDatabase, "select">,
  config: MigrationConfig,
) {
  const columns = {
    hash: text("hash").notNull(),
    name: text("name"),
    createdAt: integer("created_at"),
  };
  const name = config.migrationsTable ?? "__drizzle_migrations";
  const journal = sqliteTable(name, columns);
  const expected = readMigrationFiles(config);
  const applied = await db.select().from(journal);
  if (
    expected.length !== applied.length ||
    expected.some(
      (migration) =>
        !applied.some(
          (row) =>
            row.name === migration.name &&
            row.hash === migration.hash &&
            row.createdAt === migration.folderMillis,
        ),
    )
  ) {
    throw new Error(
      "Project migrations are not current. Apply reviewed migrations before starting services.",
    );
  }
}
