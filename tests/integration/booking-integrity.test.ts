import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let prisma: PrismaClient;
let dataDir: string;
let fieldId: string;
let customerId: string;

const startsAt = new Date("2026-06-01T10:00:00Z");
const endsAt = new Date("2026-06-01T11:00:00Z");

function bookingData(reference: string, overrides: Record<string, unknown> = {}) {
  return {
    reference,
    fieldId,
    customerId,
    status: "CONFIRMED" as const,
    startsAt,
    endsAt,
    durationMinutes: 60,
    subtotal: "200.00",
    total: "200.00",
    amountDue: "200.00",
    customerName: "Client Test",
    customerEmail: "client-test@example.com",
    customerPhone: "+212600000000",
    ...overrides,
  };
}

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), "playzone-it-"));
  process.env.PGLITE_DATA_DIR = dataDir;

  // Apply the real migration (including the overlap trigger and CHECK
  // constraints) to a throwaway embedded PostgreSQL database.
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite(dataDir);
  await pg.waitReady;
  const migration = readFileSync(
    join(process.cwd(), "prisma", "migrations", "0001_init", "migration.sql"),
    "utf8",
  );
  await pg.exec(migration);
  await pg.close();

  const { createPrismaClient } = await import("@/lib/db-factory");
  prisma = createPrismaClient({ pgliteDir: dataDir });

  const customer = await prisma.user.create({
    data: { email: "customer-it@example.com", passwordHash: "not-used", name: "Client IT" },
  });
  customerId = customer.id;

  const ownerUser = await prisma.user.create({
    data: { email: "owner-it@example.com", passwordHash: "not-used", name: "Gérant IT", role: "OWNER" },
  });
  const owner = await prisma.ownerProfile.create({
    data: { userId: ownerUser.id, businessName: "IT Sports", status: "VERIFIED" },
  });
  const sport = await prisma.sport.create({ data: { name: "Football", slug: "football-it" } });
  const facility = await prisma.facility.create({
    data: {
      ownerId: owner.id,
      name: "Complexe IT",
      slug: "complexe-it",
      address: "1 rue des Tests",
      city: "Fès",
      status: "PUBLISHED",
    },
  });
  const field = await prisma.field.create({
    data: {
      facilityId: facility.id,
      sportId: sport.id,
      name: "Terrain IT",
      slug: "terrain-it",
      status: "PUBLISHED",
    },
  });
  fieldId = field.id;
});

afterAll(async () => {
  await prisma?.$disconnect().catch(() => undefined);
  try {
    rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // PGlite may still hold a Windows file handle; the temp folder is disposable.
  }
});

describe("booking integrity (PGlite/PostgreSQL)", () => {
  it("stores a confirmed booking", async () => {
    const booking = await prisma.booking.create({ data: bookingData("IT-001") });
    expect(booking.reference).toBe("IT-001");
    expect(booking.status).toBe("CONFIRMED");
  });

  it("rejects an overlapping confirmed booking at the database level", async () => {
    await expect(
      prisma.booking.create({
        data: bookingData("IT-002", {
          startsAt: new Date("2026-06-01T10:30:00Z"),
          endsAt: new Date("2026-06-01T11:30:00Z"),
        }),
      }),
    ).rejects.toThrow();
  });

  it("allows a back-to-back booking that does not overlap", async () => {
    const adjacent = await prisma.booking.create({
      data: bookingData("IT-003", {
        startsAt: endsAt,
        endsAt: new Date("2026-06-01T12:00:00Z"),
      }),
    });
    expect(adjacent.reference).toBe("IT-003");
  });

  it("does not block cancelled bookings from occupying the same interval", async () => {
    const cancelled = await prisma.booking.create({
      data: bookingData("IT-004", {
        status: "CANCELLED",
        startsAt: new Date("2026-06-01T10:15:00Z"),
        endsAt: new Date("2026-06-01T10:45:00Z"),
      }),
    });
    expect(cancelled.status).toBe("CANCELLED");
  });

  it("enforces positive duration and end > start", async () => {
    await expect(
      prisma.booking.create({
        data: bookingData("IT-005", { durationMinutes: 0 }),
      }),
    ).rejects.toThrow();

    await expect(
      prisma.booking.create({
        data: bookingData("IT-006", {
          startsAt: new Date("2026-06-01T15:00:00Z"),
          endsAt: new Date("2026-06-01T14:00:00Z"),
        }),
      }),
    ).rejects.toThrow();
  });

  it("forbids negative monetary amounts", async () => {
    await expect(
      prisma.booking.create({
        data: bookingData("IT-007", {
          status: "COMPLETED",
          startsAt: new Date("2026-06-01T16:00:00Z"),
          endsAt: new Date("2026-06-01T17:00:00Z"),
          subtotal: "-1.00",
        }),
      }),
    ).rejects.toThrow();
  });

  it("enforces the per-facility opening-hours uniqueness", async () => {
    const facility = await prisma.facility.findFirstOrThrow({ where: { slug: "complexe-it" } });
    await prisma.openingHours.create({
      data: { facilityId: facility.id, dayOfWeek: 1, opensMinute: 480, closesMinute: 1320 },
    });
    await expect(
      prisma.openingHours.create({
        data: { facilityId: facility.id, dayOfWeek: 1, opensMinute: 600, closesMinute: 1200 },
      }),
    ).rejects.toThrow();
  });

  it("runs the advisory lock query used to serialize booking writes", async () => {
    // `pg_advisory_xact_lock` returns void; Prisma must be able to deserialize
    // the row, otherwise every POST /api/bookings fails with a 500.
    const rows = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ lock: string }>>`
        SELECT pg_advisory_xact_lock(hashtext(${fieldId}))::text AS lock
      `;

      const booking = await tx.booking.create({
        data: bookingData("IT-LOCK", {
          startsAt: new Date("2026-06-02T09:00:00Z"),
          endsAt: new Date("2026-06-02T10:00:00Z"),
        }),
      });

      return { locked, reference: booking.reference };
    });

    expect(rows.locked).toHaveLength(1);
    expect(rows.reference).toBe("IT-LOCK");
  });
});
