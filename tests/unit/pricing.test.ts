import { describe, expect, it } from "vitest";
import { calculatePrice, minimumPricePerHourCents, PricingError } from "@/lib/booking/pricing";

const base = {
  id: "base",
  label: "Standard",
  dayOfWeek: null,
  startMinute: 0,
  endMinute: 1440,
  pricePerHourCents: 20_000,
  priority: 0,
  isPeak: false,
};

const peak = {
  id: "peak",
  label: "Heures de pointe",
  dayOfWeek: null,
  startMinute: 18 * 60,
  endMinute: 23 * 60,
  pricePerHourCents: 30_000,
  priority: 10,
  isPeak: true,
};

const weekend = {
  id: "weekend",
  label: "Week-end",
  dayOfWeek: 6,
  startMinute: 0,
  endMinute: 1440,
  pricePerHourCents: 25_000,
  priority: 5,
  isPeak: false,
};

describe("calculatePrice", () => {
  it("prices a standard weekday hour", () => {
    const result = calculatePrice({
      rules: [base, peak],
      dateKey: "2026-06-01", // Monday
      startMinute: 10 * 60,
      durationMinutes: 60,
    });

    expect(result.totalCents).toBe(20_000);
    expect(result.isPeak).toBe(false);
    expect(result.lines).toHaveLength(1);
  });

  it("splits an interval across a peak boundary", () => {
    const result = calculatePrice({
      rules: [base, peak],
      dateKey: "2026-06-01",
      startMinute: 17 * 60,
      durationMinutes: 120,
    });

    // 17:00–18:00 at 200 MAD, 18:00–19:00 at 300 MAD.
    expect(result.totalCents).toBe(50_000);
    expect(result.isPeak).toBe(true);
    expect(result.lines.map((line) => [line.startMinute, line.endMinute, line.amountCents])).toEqual([
      [1020, 1080, 20_000],
      [1080, 1140, 30_000],
    ]);
  });

  it("prefers a day-specific weekend rule over the wildcard rule", () => {
    const result = calculatePrice({
      rules: [base, peak, weekend],
      dateKey: "2026-06-06", // Saturday
      startMinute: 10 * 60,
      durationMinutes: 60,
    });

    expect(result.totalCents).toBe(25_000);
    expect(result.lines[0]?.ruleId).toBe("weekend");
  });

  it("supports half-hour durations with cent rounding", () => {
    const result = calculatePrice({
      rules: [{ ...base, pricePerHourCents: 12_500 }],
      dateKey: "2026-06-01",
      startMinute: 9 * 60,
      durationMinutes: 30,
    });

    expect(result.totalCents).toBe(6_250);
    expect(result.lines[0]?.durationMinutes).toBe(30);
  });

  it("rejects intervals without any covering rule", () => {
    const morningOnly = { ...base, startMinute: 0, endMinute: 12 * 60 };
    expect(() =>
      calculatePrice({
        rules: [morningOnly],
        dateKey: "2026-06-01",
        startMinute: 18 * 60,
        durationMinutes: 60,
      }),
    ).toThrow(PricingError);
  });

  it("rejects invalid durations and intervals outside the day", () => {
    expect(() =>
      calculatePrice({ rules: [base], dateKey: "2026-06-01", startMinute: 600, durationMinutes: 0 }),
    ).toThrow(PricingError);
    expect(() =>
      calculatePrice({ rules: [base], dateKey: "2026-06-01", startMinute: 23 * 60, durationMinutes: 120 }),
    ).toThrow(PricingError);
  });

  it("ignores inactive rules and reports the minimum active price", () => {
    const inactive = { ...base, id: "inactive", pricePerHourCents: 1_000, isActive: false };
    const result = calculatePrice({
      rules: [base, inactive],
      dateKey: "2026-06-01",
      startMinute: 10 * 60,
      durationMinutes: 60,
    });

    expect(result.totalCents).toBe(20_000);
    expect(minimumPricePerHourCents([base, inactive])).toBe(20_000);
    expect(minimumPricePerHourCents([inactive])).toBeNull();
  });

  it("prices 90 minutes across a rule boundary proportionally", () => {
    const result = calculatePrice({
      rules: [
        { ...base, pricePerHourCents: 20_000 },
        { ...peak, startMinute: 18 * 60, endMinute: 19 * 60, pricePerHourCents: 40_000 },
      ],
      dateKey: "2026-06-01",
      startMinute: 17 * 60 + 30,
      durationMinutes: 90,
    });

    // 30 min at 200/h = 100, 60 min at 400/h = 400.
    expect(result.totalCents).toBe(50_000);
  });
});
