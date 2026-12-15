# Persistence verification

Each suite creates a disposable SQLite file with WAL and foreign keys.
The tests exercise the registry adapter directly and use the pinned Drizzle Kit SDK
(`drizzle-kit/cli`) to generate migrations from the site fixture and schema variants.
The Better Auth tables are test-only. Hosts supply their real user schema.

```sh
pnpm test
pnpm typecheck
pnpm test:persistence
pnpm test:reservations-storage
pnpm test:supports-github
node --test tests/menus-storage/cards.integration.mjs tests/blogs-storage/authorship.integration.mjs tests/agents/connection.integration.mjs
```

The storage suites additionally use local MinIO for private objects. Drive,
Blogs and Menus close and reopen the SQLite client within each suite.

```sh
docker compose -f tests/drive-storage/compose.yaml up -d --wait
docker compose -f tests/blogs-storage/compose.yaml up -d --wait
docker compose -f tests/menus-storage/compose.yaml up -d --wait
pnpm test:storage
pnpm test:blogs-storage
pnpm test:menus-storage
pnpm test:supports-storage
node --test tests/agents/storage.integration.mjs
```

The composed fixture applies migrations through the Drizzle migrator and verifies repeat
execution preserves users, credentials and sessions. Real Better Auth admin APIs
exercise identity/profile atomicity, auth-hook rollback, duplicate email, invitation
failure, employee membership, project ownership and restricted deletion. Tests
never send mail; the host invitation callback is a local delivery spy.

Storage suites create fresh databases from the current registry schema exports
using the same SDK. The Blogs suite checks authorship in a disposable file.
The Menus suite checks
defaults and constraints against the current schema and tests menu adoption in a
disposable database seeded with a minimal previous schema.

`schema.types.ts` is compile-only coverage for inferred records and actual host
transaction/auth compatibility. `tests/persistence.test.mjs` rejects handwritten
runtime SQL and checks schema-only distribution. Runtime SQL in test setup is intentional.

`blog-startup.integration.mjs` uses a disposable SQLite file and its migration
journal. It generates the current composed schema, checks
that startup rejects a pending migration, then applies it through Drizzle's migrator.
After seeding credentials/sessions, Drive records and blog documents/history/images,
it verifies that replay preserves data and the single journal entry. Editing applied
SQL or leaving blog projections incomplete blocks startup. Projection repair is
repeatable and preserves documents, history and object keys without touching objects.

Customer regressions cover manual resend after losing the creation response,
invitation preservation on profile-only edits, bounded pages and per-record
authorization including empty pages with continuations. The Drive suite checks
a wide subtree, bounded query parameters/results and rollback after a later
mutation batch fails.

Customers–Bexio uses the same composed fixture to verify its installation-scoped
unique person constraint, competing database connections, rollback after auth
creation and before commit, invitation resend, and bulk recovery after losing a
committed account response. The tests mock Bexio calls and use Better Auth and SQLite.

Supports is included in the composed migration fixture. Its dedicated
`pnpm test:supports-storage` suite uses a disposable SQLite file and a
private bucket on the Blogs MinIO fixture. It verifies staff membership, retry receipts,
concurrent writes, attachment claims, migration replay and recoverable cleanup.
