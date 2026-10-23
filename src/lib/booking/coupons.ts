export type CouponTypeLike = "PERCENT" | "FIXED";

export type CouponInput = {
  code: string;
  type: CouponTypeLike;
  /** PERCENT → percentage points (10 = 10%). FIXED → amount in currency units (50 = 50 MAD). */
  value: number;
  minAmountCents: number | null;
  maxDiscountCents: number | null;
  startsAt: Date | null;
  endsAt: Date | null;
  maxRedemptions: number | null;
  perCustomerLimit: number;
  redemptionCount: number;
  isActive: boolean;
  fieldId: string | null;
  ownerId: string | null;
};

export type CouponRejectionReason =
  | "INACTIVE"
  | "NOT_STARTED"
  | "EXPIRED"
  | "MIN_AMOUNT"
  | "LIMIT_REACHED"
  | "PER_CUSTOMER_LIMIT"
  | "WRONG_FIELD"
  | "WRONG_OWNER"
  | "INVALID_VALUE";

export type CouponEvaluation =
  | { ok: true; discountCents: number; code: string; description: string }
  | { ok: false; reason: CouponRejectionReason; message: string };

export const COUPON_ERRORS: Record<CouponRejectionReason, string> = {
  INACTIVE: "Ce code promo n'est plus actif.",
  NOT_STARTED: "Ce code promo n'est pas encore valable.",
  EXPIRED: "Ce code promo a expiré.",
  MIN_AMOUNT: "Le montant minimum de réservation n'est pas atteint pour ce code promo.",
  LIMIT_REACHED: "Ce code promo a atteint sa limite d'utilisation.",
  PER_CUSTOMER_LIMIT: "Vous avez déjà utilisé ce code promo.",
  WRONG_FIELD: "Ce code promo ne s'applique pas à ce terrain.",
  WRONG_OWNER: "Ce code promo ne s'applique pas à cet établissement.",
  INVALID_VALUE: "Ce code promo est mal configuré.",
};

export function normalizeCouponCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Server-side coupon validation. Never trust a discount sent by the client.
 */
export function evaluateCoupon(params: {
  coupon: CouponInput | null;
  subtotalCents: number;
  customerRedemptions: number;
  fieldId: string;
  facilityOwnerId: string;
  now?: Date;
}): CouponEvaluation {
  const { coupon, subtotalCents, customerRedemptions, fieldId, facilityOwnerId } = params;
  const now = params.now ?? new Date();

  if (!coupon) {
    return { ok: false, reason: "INACTIVE", message: "Code promo introuvable." };
  }

  if (!coupon.isActive) return { ok: false, reason: "INACTIVE", message: COUPON_ERRORS.INACTIVE };
  if (coupon.startsAt && coupon.startsAt > now) {
    return { ok: false, reason: "NOT_STARTED", message: COUPON_ERRORS.NOT_STARTED };
  }
  if (coupon.endsAt && coupon.endsAt < now) {
    return { ok: false, reason: "EXPIRED", message: COUPON_ERRORS.EXPIRED };
  }
  if (coupon.maxRedemptions !== null && coupon.redemptionCount >= coupon.maxRedemptions) {
    return { ok: false, reason: "LIMIT_REACHED", message: COUPON_ERRORS.LIMIT_REACHED };
  }
  if (coupon.perCustomerLimit > 0 && customerRedemptions >= coupon.perCustomerLimit) {
    return { ok: false, reason: "PER_CUSTOMER_LIMIT", message: COUPON_ERRORS.PER_CUSTOMER_LIMIT };
  }
  if (coupon.minAmountCents !== null && subtotalCents < coupon.minAmountCents) {
    return { ok: false, reason: "MIN_AMOUNT", message: COUPON_ERRORS.MIN_AMOUNT };
  }
  if (coupon.fieldId && coupon.fieldId !== fieldId) {
    return { ok: false, reason: "WRONG_FIELD", message: COUPON_ERRORS.WRONG_FIELD };
  }
  if (coupon.ownerId && coupon.ownerId !== facilityOwnerId) {
    return { ok: false, reason: "WRONG_OWNER", message: COUPON_ERRORS.WRONG_OWNER };
  }

  let discountCents = 0;
  if (coupon.type === "PERCENT") {
    if (coupon.value <= 0 || coupon.value > 100) {
      return { ok: false, reason: "INVALID_VALUE", message: COUPON_ERRORS.INVALID_VALUE };
    }
    discountCents = Math.round((subtotalCents * coupon.value) / 100);
  } else {
    if (coupon.value <= 0) {
      return { ok: false, reason: "INVALID_VALUE", message: COUPON_ERRORS.INVALID_VALUE };
    }
    discountCents = Math.round(coupon.value * 100);
  }

  if (coupon.maxDiscountCents !== null) {
    discountCents = Math.min(discountCents, coupon.maxDiscountCents);
  }

  discountCents = Math.max(0, Math.min(subtotalCents, discountCents));

  if (discountCents === 0) {
    return { ok: false, reason: "INVALID_VALUE", message: "Ce code promo ne réduit pas le montant." };
  }

  return {
    ok: true,
    discountCents,
    code: coupon.code,
    description:
      coupon.type === "PERCENT"
        ? `−${coupon.value} % avec le code ${coupon.code}`
        : `−${(coupon.value).toFixed(0)} ${"MAD"} avec le code ${coupon.code}`,
  };
}
