import "../drive-storage/register.mjs";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { createSqliteClient } from "../../registry/components/utils/database-client.ts";

// Use the pinned Kit CLI. The SQLite Kit package has no public in-memory diff API.
const cache = new Map();
export async function generatedMigration(schema = "schema", before) {
  const key = JSON.stringify([schema, before]);
  if (cache.has(key)) return cache.get(key);
  const out = await mkdtemp(join(tmpdir(), "forge-kit-"));
  try {
    async function generate(file, name) {
      await promisify(execFile)(process.execPath, [
        "node_modules/drizzle-kit/bin.cjs",
        "generate",
        "--dialect",
        "sqlite",
        "--schema",
        "tests/persistence/" + file + ".ts",
        "--out",
        out,
        "--name",
        name,
      ]);
    }
    if (before) await generate(before, "before");
    await generate(schema, "current");
    const dir = (await readdir(out)).find((name) => name.endsWith("_current"));
    if (!dir && schema !== before) throw new Error("Missing generated migration for " + schema);
    const statements = dir
      ? (await readFile(join(out, dir, "migration.sql"), "utf8"))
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
