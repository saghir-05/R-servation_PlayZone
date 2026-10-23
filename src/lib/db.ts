import { createPrismaClient, type AppPrismaClient } from "@/lib/db-factory";

/**
 * Lazy singleton.
 *
 * PrismaClient is only constructed on first property access. This matters for
 * `next build`: importing a page module must never open the embedded database
 * or connect to PostgreSQL.
 */
const globalForPrisma = globalThis as unknown as { __playzonePrisma?: AppPrismaClient };

export function getDb(): AppPrismaClient {
  if (!globalForPrisma.__playzonePrisma) {
    globalForPrisma.__playzonePrisma = createPrismaClient();
  }
  return globalForPrisma.__playzonePrisma;
}

export const db = new Proxy({} as AppPrismaClient, {
  get(_target, property) {
    const client = getDb();
    const value = Reflect.get(client, property) as unknown;
    return typeof value === "function" ? value.bind(client) : value;
  },
  has(_target, property) {
    return property in getDb();
  },
}) as AppPrismaClient;
