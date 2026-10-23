import { describe, expect, it } from "vitest";
import {
  findBookingConflict,
  getDayAvailability,
  intervalsOverlap,
  type OpeningHoursInput,
} from "@/lib/booking/availability";
import { calculatePrice } from "@/lib/booking/pricing";
import { zonedMinutesToUtc } from "@/lib/dates";

const timezone = "Africa/Casablanca";
const dateKey = "2026-06-01"; // Monday
const now = new Date("2026-05-01T09:00:00Z");

const openingHours: OpeningHoursInput[] = Array.from({ length: 7 }, (_, dayOfWeek) => ({
  dayOfWeek,
  opensMinute: 8 * 60,
  closesMinute: 22 * 60,
  isClosed: dayOfWeek === 0,
}));

const rules = [
  {
    id: "base",
    label: "Standard",
    dayOfWeek: null,
    startMinute: 0,
    endMinute: 1440,
    pricePerHourCents: 20_000,
    priority: 0,
    isPeak: false,
  },
];

function availability(overrides: Partial<Parameters<typeof getDayAvailability>[0]> = {}) {
  return getDayAvailability({
    dateKey,
    timezone,
    openingHours,
    exceptions: [],
    bookings: [],
    pricingRules: rules,
    durationMinutes: 60,
    slotMinutes: 60,
    now,
    minAdvanceMinutes: 60,
    maxAdvanceDays: 60,
    ...overrides,
  });
}

describe("availability helpers", () => {
  it("detects overlapping intervals and ignores touching intervals", () => {
    const start = new Date("2026-06-01T10:00:00Z");
    const end = new Date("2026-06-01T11:00:00Z");
    expect(intervalsOverlap(start, end, new Date("2026-06-01T10:30:00Z"), new Date("2026-06-01T11:30:00Z"))).toBe(true);
    expect(intervalsOverlap(start, end, end, new Date("2026-06-01T12:00:00Z"))).toBe(false);
  });

  it("finds conflicting bookings but ignores cancelled ones", () => {
    const start = new Date("2026-06-01T10:00:00Z");
    const end = new Date("2026-06-01T11:00:00Z");
    const existing = [{ id: "b1", startsAt: new Date("2026-06-01T10:30:00Z"), endsAt: new Date("2026-06-01T12:00:00Z"), status: "CONFIRMED" }];

    expect(findBookingConflict(existing, start, end)?.id).toBe("b1");
    expect(findBookingConflict([{ ...existing[0], status: "CANCELLED" }], start, end)).toBeNull();
  });
});

describe("getDayAvailability", () => {
  it("generates one slot per opening hour with computed prices", () => {
    const day = availability();
    expect(day.isClosed).toBe(false);
    expect(day.opening).toEqual({ opensMinute: 480, closesMinute: 1320 });
    expect(day.slots).toHaveLength(14);
    expect(day.slots[0]).toMatchObject({ startMinute: 480, priceCents: 20_000, available: true });
    expect(day.slots.at(-1)?.startMinute).toBe(21 * 60);
  });

  it("marks a booked interval unavailable without affecting its neighbours", () => {
    const day = availability({
      bookings: [
        {
          id: "booked",
          startsAt: zonedMinutesToUtc(dateKey, 10 * 60, timezone),
          endsAt: zonedMinutesToUtc(dateKey, 11 * 60, timezone),
          status: "CONFIRMED",
        },
      ],
    });

    expect(day.slots.find((slot) => slot.startMinute === 10 * 60)).toMatchObject({
      available: false,
      reason: "BOOKED",
    });
    expect(day.slots.find((slot) => slot.startMinute === 11 * 60)?.available).toBe(true);
  });

  it("respects a full-day closure", () => {
    const day = availability({
      exceptions: [
        {
          id: "closure",
          fieldId: null,
          type: "CLOSURE",
          startsAt: zonedMinutesToUtc(dateKey, 0, timezone),
          endsAt: zonedMinutesToUtc("2026-06-02", 0, timezone),
          reason: "Fermeture exceptionnelle",
        },
      ],
    });

    expect(day.isClosed).toBe(true);
    expect(day.closedReason).toBe("FULLY_BLOCKED");
    expect(day.message).toContain("Fermeture");
  });

  it("blocks only the affected slot for a partial maintenance window", () => {
    const day = availability({
      exceptions: [
        {
          id: "maintenance",
          fieldId: null,
          type: "MAINTENANCE",
          startsAt: zonedMinutesToUtc(dateKey, 12 * 60, timezone),
          endsAt: zonedMinutesToUtc(dateKey, 13 * 60, timezone),
        },
      ],
    });

    expect(day.slots.find((slot) => slot.startMinute === 12 * 60)?.reason).toBe("BLOCKED");
    expect(day.slots.find((slot) => slot.startMinute === 13 * 60)?.available).toBe(true);
  });

  it("returns a closed day when opening hours are disabled", () => {
    const closed = openingHours.map((row) => ({ ...row, isClosed: true }));
    const day = availability({ openingHours: closed });
    expect(day.closedReason).toBe("CLOSED_DAY");
    expect(day.slots).toHaveLength(0);
  });

  it("rejects past dates and dates beyond the booking horizon", () => {
    expect(availability({ dateKey: "2026-04-01" }).closedReason).toBe("PAST");
    expect(availability({ dateKey: "2026-08-01", maxAdvanceDays: 30 }).closedReason).toBe("TOO_FAR");
  });

  it("marks slots inside the lead time as too soon", () => {
    const day = getDayAvailability({
      dateKey,
      timezone,
      openingHours,
      exceptions: [],
      bookings: [],
      pricingRules: rules,
      durationMinutes: 60,
      slotMinutes: 60,
      now: zonedMinutesToUtc(dateKey, 10 * 60, timezone),
      minAdvanceMinutes: 120,
      maxAdvanceDays: 60,
    });

    expect(day.slots.find((slot) => slot.startMinute === 10 * 60)?.reason).toBe("TOO_SOON");
    expect(day.slots.find((slot) => slot.startMinute === 11 * 60)?.reason).toBe("TOO_SOON");
    expect(day.slots.find((slot) => slot.startMinute === 12 * 60)?.available).toBe(true);
  });

  it("uses custom special hours for the day", () => {
    const day = availability({
      exceptions: [
        {
          id: "special",
          fieldId: null,
          type: "SPECIAL_HOURS",
          startsAt: zonedMinutesToUtc(dateKey, 0, timezone),
          endsAt: zonedMinutesToUtc("2026-06-02", 0, timezone),
          startMinute: 14 * 60,
          endMinute: 18 * 60,
        },
      ],
    });

    expect(day.opening).toEqual({ opensMinute: 14 * 60, closesMinute: 18 * 60 });
    expect(day.slots[0]?.startMinute).toBe(14 * 60);
  });

  it("returns no price rather than guessing when no rule covers a slot", () => {
    const day = getDayAvailability({
      dateKey,
      timezone,
      openingHours,
      exceptions: [],
      bookings: [],
      pricingRules: [{ ...rules[0], startMinute: 0, endMinute: 9 * 60 }],
      durationMinutes: 60,
      slotMinutes: 60,
      now,
      minAdvanceMinutes: 0,
      maxAdvanceDays: 60,
    });

    expect(day.slots.find((slot) => slot.startMinute === 12 * 60)).toMatchObject({
      available: false,
      reason: "NO_PRICE",
      priceCents: 0,
    });
  });
});

describe("pricing used by availability", () => {
  it("matches the price of a slot", () => {
    const day = availability();
    const slot = day.slots[5];
    const price = calculatePrice({
      rules,
      dateKey,
      startMinute: slot.startMinute,
      durationMinutes: 60,
      currency: "MAD",
    });
    expect(price.totalCents).toBe(slot.priceCents);
  });
});
