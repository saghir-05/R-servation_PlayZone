import "dotenv/config";
import { readFileSync, mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { createPrismaClient } from "../src/lib/db-factory";
import { seed } from "../prisma/seed";

const MIGRATION_NAME = "0001_init";

async function initPglite() {
  const { PGlite } = await import("@electric-sql/pglite");
  const dataDir = process.env.PGLITE_DATA_DIR?.trim();
  if (!dataDir) throw new Error("PGLITE_DATA_DIR is not set.");

  const sql = readFileSync(
    join(process.cwd(), "prisma", "migrations", MIGRATION_NAME, "migration.sql"),
    "utf8",
  );

  mkdirSync(dirname(resolve(dataDir)), { recursive: true });
  const pg = new PGlite(dataDir);
  await pg.waitReady;

  await pg.exec(`
    CREATE TABLE IF NOT EXISTS playzone_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  const applied = await pg.query<{ name: string }>(
    "SELECT name FROM playzone_migrations WHERE name = $1",
    [MIGRATION_NAME],
  );

  if (applied.rows.length === 0) {
    console.log("→ Applying PostgreSQL schema to embedded PGlite database…");
    await pg.exec(sql);
    await pg.query("INSERT INTO playzone_migrations (name) VALUES ($1)", [MIGRATION_NAME]);
    console.log("✓ Schema applied.");
  } else {
    console.log("✓ Schema already applied.");
  }

  await pg.close();
}

async function main() {
  const isPglite = Boolean(process.env.PGLITE_DATA_DIR?.trim());

  if (isPglite) {
    await initPglite();
  } else {
    console.log("→ Applying migrations to PostgreSQL…");
    const { execSync } = await import("node:child_process");
    execSync("npx prisma migrate deploy", { stdio: "inherit" });
  }

  const client = createPrismaClient();
  await seed(client);

  if (isPglite) {
    // PGlite keeps a worker thread alive; exit explicitly after success.
    process.exit(0);
  }
}

main().catch((error) => {
  console.error("\n✗ Database initialization failed:\n", error);
  process.exit(1);
});
