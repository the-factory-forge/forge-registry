import "../drive-storage/register.mjs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { generate } from "drizzle-kit/cli";

import { createSqliteClient } from "../../registry/components/utils/database-client.ts";

const cache = new Map();
export async function generatedMigration(schema = "schema", before) {
  const key = JSON.stringify([schema, before]);
  if (cache.has(key)) return cache.get(key);
  const out = await mkdtemp(join(tmpdir(), "forge-kit-"));
  try {
    async function generateFile(file, name) {
      const result = await generate({
        dialect: "sqlite",
        schema: `tests/persistence/${file}.ts`,
        out,
        name,
      });
      if (result.status === "ok" && result.migration_path) return result.migration_path;
      if (result.status === "no_changes" && name === "current" && schema === before) return null;
      throw new Error(`Failed to generate migration for ${file}: ${JSON.stringify(result)}`);
    }
    if (before) await generateFile(before, "before");
    const migration = await generateFile(schema, "current");
    const statements = migration
      ? (await readFile(migration, "utf8"))
          .split("--> statement-breakpoint")
          .map((sql) => sql.trim())
          .filter(Boolean)
      : [];
    cache.set(key, statements);
    return statements;
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

export async function initializeStorage(pool, schema, before) {
  for (const sql of await generatedMigration(schema, before)) await pool.client.execute(sql);
}

export async function sqliteFixture(t) {
  const directory = await mkdtemp(join(tmpdir(), "forge-site-"));
  const url = pathToFileURL(join(directory, "site.sqlite")).href;
  const client = createSqliteClient(url);
  const close = async () => {
    client.close();
    await rm(directory, { recursive: true, force: true });
  };
  t?.after(close);
  await client.execute("PRAGMA journal_mode=WAL");
  const fk = await client.execute("PRAGMA foreign_keys");
  if (fk.rows[0].foreign_keys !== 1) throw new Error("SQLite foreign keys must be enabled.");
  /** Fixture columns used to look up object keys are stored as text.
   * @returns {Promise<Array<Record<string, unknown> & {id:string, key:string, space_id:string, storage_id:string, storage_name:string}>>}
   */
  async function query(parts, ...args) {
    const { rows } = await client.execute({ sql: parts.join("?"), args });
    return rows.map((row) => {
      for (const key of ["document", "sizes", "result"])
        if (typeof row[key] === "string") row[key] = JSON.parse(row[key]);
      return row;
    });
  }
  return Object.assign(query, { client, close, url });
}
