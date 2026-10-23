import "dotenv/config";
import { rmSync } from "node:fs";
import { join } from "node:path";

async function main() {
  const dataDir = process.env.PGLITE_DATA_DIR?.trim();

  if (dataDir) {
    const target = join(process.cwd(), dataDir);
    console.log(`→ Removing embedded database at ${target}…`);
    rmSync(target, { recursive: true, force: true });
  } else {
    console.log("→ Resetting PostgreSQL database via prisma migrate reset…");
    const { execSync } = await import("node:child_process");
    execSync("npx prisma migrate reset --force --skip-seed", { stdio: "inherit" });
  }

  const { spawnSync } = await import("node:child_process");
  const result = spawnSync("npx", ["tsx", "scripts/db-init.ts"], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
