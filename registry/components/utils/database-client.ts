import { setTimeout as delay } from "node:timers/promises";

import {
  createClient,
  LibsqlError,
  type InStatement,
  type InArgs,
  type TransactionMode,
} from "@libsql/client";

// libSQL runs SQLite on the JS thread. A blocking busy handler could prevent
// the current writer from finishing an awaited transaction on that same thread.
async function waitForWriter<T>(operation: () => Promise<T>) {
  const deadline = Date.now() + 5_000;
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (!(error instanceof LibsqlError) || error.code !== "SQLITE_BUSY" || Date.now() >= deadline)
        throw error;
      await delay(Math.min(2 ** attempt, 50));
    }
  }
}

/** Server-only local file adapter. Hosts own path checks, WAL and migrations. */
export function createSqliteClient(url: string) {
  if (!url.startsWith("file:") || url.includes(":memory:") || /[?#]/.test(url)) {
    throw new Error("Expected a file-backed SQLite URL.");
  }
  const config = { url, timeout: 0 };
  const client = createClient(config);
  // Retry only a busy standalone statement or BEGIN. Never replay a transaction
  // callback, a COMMIT or a provider side effect.

  client.transaction = (mode: TransactionMode = "write") =>
    waitForWriter(async () => {
      if (client.closed) throw new Error("SQLite client is closed.");
      // A failed BEGIN can leave a libSQL pooled connection with an unfinished
      // statement. Give each attempt a fresh connection and close it on settlement.
      const dedicated = createClient(config);
      try {
        const tx = await dedicated.transaction(mode);
        const commit = tx.commit.bind(tx);
        const rollback = tx.rollback.bind(tx);
        const close = tx.close.bind(tx);
        tx.commit = () => commit().finally(() => dedicated.close());
        tx.rollback = () => rollback().finally(() => dedicated.close());
        tx.close = () => {
          try {
            close();
          } finally {
            dedicated.close();
          }
        };
        return tx;
      } catch (error) {
        dedicated.close();
        throw error;
      }
    });
  client.execute = (statement: InStatement, args?: InArgs) =>
    waitForWriter(async () => {
      if (client.closed) throw new Error("SQLite client is closed.");
      const dedicated = createClient(config);
      try {
        return await (typeof statement === "string"
          ? dedicated.execute(statement, args)
          : dedicated.execute(statement));
      } finally {
        dedicated.close();
      }
    });
  return client;
}
