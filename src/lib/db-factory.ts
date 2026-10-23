import { PrismaClient } from "@prisma/client";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

/**
 * Creates a Prisma client.
 *
 * - With PGLITE_DATA_DIR set, it uses PGlite, an embedded PostgreSQL build,
 *   through Prisma's driver-adapter API. This makes the demo runnable with no
 *   database server while preserving PostgreSQL semantics (PL/pgSQL triggers,
 *   advisory locks, partial indexes, …).
 * - Otherwise it connects to the real PostgreSQL instance in DATABASE_URL.
 *
 * The Prisma schema is always `provider = "postgresql"`, so production simply
 * removes PGLITE_DATA_DIR.
 */
export function createPrismaClient(options?: { pgliteDir?: string | null }) {
  const pgliteDir =
    options?.pgliteDir === undefined ? process.env.PGLITE_DATA_DIR?.trim() || null : options.pgliteDir;

  const log: ("error" | "warn")[] = process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"];

  if (pgliteDir) {
    // Imported lazily: these packages pull in WASM and must not be evaluated
    // in an Edge runtime or during static analysis.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PGlite } = require("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PrismaPGlite } = require("pglite-prisma-adapter") as typeof import("pglite-prisma-adapter");

    // PGlite creates its data directory but not its parents.
    mkdirSync(dirname(resolve(pgliteDir)), { recursive: true });

    const pglite = new PGlite(pgliteDir);
    const adapter = new PrismaPGlite(pglite);

    // The adapter ships its own copy of @prisma/driver-adapter-utils, which is
    // structurally identical but nominally distinct from Prisma's. The cast
    // keeps both versions of the interface happy without changing behaviour.
    return new PrismaClient({ adapter: adapter as never, log });
  }

  return new PrismaClient({ log });
}

export type AppPrismaClient = ReturnType<typeof createPrismaClient>;
