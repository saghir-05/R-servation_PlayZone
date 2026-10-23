import { describe, expect, it } from "vitest";
import { evaluateCoupon, normalizeCouponCode, type CouponInput } from "@/lib/booking/coupons";

const now = new Date("2026-06-01T12:00:00Z");

function coupon(overrides: Partial<CouponInput> = {}): CouponInput {
  return {
    code: "WELCOME10",
    type: "PERCENT",
    value: 10,
    minAmountCents: null,
    maxDiscountCents: null,
    startsAt: null,
    endsAt: null,
    maxRedemptions: null,
    perCustomerLimit: 1,
    redemptionCount: 0,
    isActive: true,
    fieldId: null,
    ownerId: null,
    ...overrides,
  };
}

function evaluate(overrides: Partial<CouponInput> = {}, subtotalCents = 20_000, customerRedemptions = 0) {
  return evaluateCoupon({
    coupon: coupon(overrides),
    subtotalCents,
    customerRedemptions,
    fieldId: "field-1",
    facilityOwnerId: "owner-1",
    now,
  });
}

describe("evaluateCoupon", () => {
  it("normalizes codes", () => {
    expect(normalizeCouponCode("  welcome10 ")).toBe("WELCOME10");
  });

  it("applies a percentage discount", () => {
    const result = evaluate();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.discountCents).toBe(2_000);
      expect(result.code).toBe("WELCOME10");
    }
  });

  it("applies a fixed discount and caps it at the subtotal", () => {
    const result = evaluate({ type: "FIXED", value: 500 }, 30_000);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.discountCents).toBe(30_000);
  });

  it("enforces the maximum discount", () => {
    const result = evaluate({ maxDiscountCents: 1_500 }, 20_000);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.discountCents).toBe(1_500);
  });

  it("rejects an unknown coupon", () => {
    const result = evaluateCoupon({
      coupon: null,
      subtotalCents: 20_000,
      customerRedemptions: 0,
      fieldId: "field-1",
      facilityOwnerId: "owner-1",
      now,
    });
    expect(result).toMatchObject({ ok: false, reason: "INACTIVE" });
  });

  it.each([
    [{ isActive: false }, "INACTIVE"],
    [{ startsAt: new Date("2026-07-01T00:00:00Z") }, "NOT_STARTED"],
    [{ endsAt: new Date("2026-05-01T00:00:00Z") }, "EXPIRED"],
    [{ maxRedemptions: 3, redemptionCount: 3 }, "LIMIT_REACHED"],
    [{ minAmountCents: 50_000 }, "MIN_AMOUNT"],
    [{ fieldId: "another-field" }, "WRONG_FIELD"],
    [{ ownerId: "another-owner" }, "WRONG_OWNER"],
  ] as const)("rejects %j with reason %s", (overrides, reason) => {
    const result = evaluate(overrides);
    expect(result).toMatchObject({ ok: false, reason });
  });

  it("rejects when the customer reached the per-customer limit", () => {
    expect(evaluate({}, 20_000, 1)).toMatchObject({ ok: false, reason: "PER_CUSTOMER_LIMIT" });
  });

  it("rejects malformed values", () => {
    expect(evaluate({ value: 0 })).toMatchObject({ ok: false, reason: "INVALID_VALUE" });
    expect(evaluate({ value: 150 })).toMatchObject({ ok: false, reason: "INVALID_VALUE" });
    expect(evaluate({ type: "FIXED", value: -10 })).toMatchObject({ ok: false, reason: "INVALID_VALUE" });
  });

  it("applies a coupon scoped to the matching field or owner", () => {
    expect(evaluate({ fieldId: "field-1" }).ok).toBe(true);
    expect(evaluate({ ownerId: "owner-1" }).ok).toBe(true);
  });
});
