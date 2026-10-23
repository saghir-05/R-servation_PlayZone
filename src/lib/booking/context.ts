import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  getDayAvailability,
  type AvailabilityExceptionInput,
  type DayAvailability,
  type ExceptionKind,
  type Slot,
} from "@/lib/booking/availability";
import {
  calculatePrice,
  PricingError,
  type PricingRuleInput,
} from "@/lib/booking/pricing";
import { evaluateCoupon, normalizeCouponCode, type CouponEvaluation } from "@/lib/booking/coupons";
import { shiftDateKey, zonedMinutesToUtc } from "@/lib/dates";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { toCents } from "@/lib/money";

export type DbLike = Prisma.TransactionClient;

/**
 * One canonical include tree for everything the booking engine needs.
 * Keeping it in one place avoids accidentally pricing with a partial dataset.
 */
export async function loadBookableField(client: DbLike, fieldId: string) {
  return client.field.findUnique({
    where: { id: fieldId },
    include: {
      sport: true,
      images: { orderBy: { sortOrder: "asc" } },
      pricingRules: { where: { isActive: true } },
      exceptions: true,
      facility: {
        include: {
          openingHours: true,
          exceptions: true,
          owner: {
            select: {
              id: true,
              userId: true,
              businessName: true,
              status: true,
              commissionRate: true,
              user: { select: { id: true, email: true, name: true } },
            },
          },
        },
      },
    },
  });
}

export type BookableField = NonNullable<Awaited<ReturnType<typeof loadBookableField>>>;

export function toPricingRuleInputs(
  rules: Array<{
    id: string;
    label: string;
    dayOfWeek: number | null;
    startMinute: number;
    endMinute: number;
    pricePerHour: unknown;
    priority: number;
    isPeak: boolean;
    validFrom: Date | null;
    validTo: Date | null;
    isActive: boolean;
  }>,
): PricingRuleInput[] {
  return rules.map((rule) => ({
    id: rule.id,
    label: rule.label,
    dayOfWeek: rule.dayOfWeek,
    startMinute: rule.startMinute,
    endMinute: rule.endMinute,
    pricePerHourCents: toCents(rule.pricePerHour as never),
    priority: rule.priority,
    isPeak: rule.isPeak,
    validFrom: rule.validFrom,
    validTo: rule.validTo,
    isActive: rule.isActive,
  }));
}

export function toExceptionInputs(field: BookableField): AvailabilityExceptionInput[] {
  const rows = [
    ...field.facility.exceptions.map((exception) => ({ ...exception, fieldId: exception.fieldId })),
    ...field.exceptions,
  ];

  return rows.map((exception) => ({
    id: exception.id,
    fieldId: exception.fieldId,
    type: exception.type as ExceptionKind,
    startsAt: exception.startsAt,
    endsAt: exception.endsAt,
    startMinute: exception.startMinute,
    endMinute: exception.endMinute,
    reason: exception.reason,
  }));
}

export function assertBookable(field: BookableField | null): asserts field is BookableField {
  if (!field) throw new NotFoundError("Terrain introuvable.");
  if (field.status !== "PUBLISHED" || field.facility.status !== "PUBLISHED") {
    throw new NotFoundError("Ce terrain n'est pas disponible à la réservation.");
  }
  if (field.pricingRules.length === 0) {
    throw new ConflictError("Aucun tarif n'est configuré pour ce terrain.");
  }
}

export type AvailabilityForDay = {
  day: DayAvailability;
  rules: PricingRuleInput[];
  bookings: Array<{ id: string; startsAt: Date; endsAt: Date; status: string }>;
};

export async function computeDayAvailability(
  client: DbLike,
  field: BookableField,
  dateKey: string,
  durationMinutes: number,
  options?: { now?: Date; ignoreLeadTime?: boolean; ignorePast?: boolean },
): Promise<AvailabilityForDay> {
  const timezone = field.facility.timezone;
  const now = options?.now ?? new Date();

  const dayStart = zonedMinutesToUtc(dateKey, 0, timezone);
  const dayEnd = zonedMinutesToUtc(shiftDateKey(dateKey, 1), 0, timezone);

  const bookings = await client.booking.findMany({
    where: {
      fieldId: field.id,
      startsAt: { lt: dayEnd },
      endsAt: { gt: dayStart },
      OR: [
        { status: "CONFIRMED" },
        { status: "PENDING", holdExpiresAt: { gt: now } },
      ],
    },
    select: { id: true, startsAt: true, endsAt: true, status: true },
    orderBy: { startsAt: "asc" },
  });

  const rules = toPricingRuleInputs(field.pricingRules);

  const day = getDayAvailability({
    dateKey,
    timezone,
    openingHours: field.facility.openingHours,
    exceptions: toExceptionInputs(field),
    bookings,
    pricingRules: rules,
    durationMinutes,
    slotMinutes: field.slotMinutes,
    now,
    minAdvanceMinutes: options?.ignoreLeadTime ? 0 : field.facility.minAdvanceMinutes,
    maxAdvanceDays: field.facility.maxAdvanceDays,
    bufferMinutes: field.bufferMinutes,
    currency: field.facility.currency,
  });

  return { day, rules, bookings };
}

export function findSlot(day: DayAvailability, startMinute: number): Slot | undefined {
  return day.slots.find((slot) => slot.startMinute === startMinute);
}

export type BookingQuote = {
  field: BookableField;
  day: DayAvailability;
  slot: Slot;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  currency: string;
  coupon: {
    id: string;
    code: string;
    type: "PERCENT" | "FIXED";
    value: string;
  } | null;
  couponEvaluation: CouponEvaluation | null;
};

export async function quoteBooking(params: {
  fieldId: string;
  dateKey: string;
  startMinute: number;
  durationMinutes: number;
  couponCode?: string | null;
  userId?: string | null;
  client?: DbLike;
  now?: Date;
}): Promise<BookingQuote> {
  const client = params.client ?? db;
  const field = await loadBookableField(client, params.fieldId);
  assertBookable(field);

  const duration = params.durationMinutes;
  if (duration < field.minDurationMinutes || duration > field.maxDurationMinutes) {
    throw new ValidationError(
      `La durée doit être comprise entre ${field.minDurationMinutes} et ${field.maxDurationMinutes} minutes.`,
    );
  }
  if (duration % field.slotMinutes !== 0) {
    throw new ValidationError(`La durée doit être un multiple de ${field.slotMinutes} minutes.`);
  }

  const { day } = await computeDayAvailability(client, field, params.dateKey, duration, {
    now: params.now,
  });

  const slot = findSlot(day, params.startMinute);
  if (!slot) {
    throw new ConflictError("Ce créneau ne correspond pas aux horaires d'ouverture.");
  }
  if (!slot.available) {
    throw new ConflictError(
      slot.reason === "BOOKED"
        ? "Ce créneau vient d'être réservé. Choisissez-en un autre."
        : slot.reason === "TOO_SOON"
          ? "Ce créneau est trop proche de l'heure actuelle."
          : "Ce créneau n'est pas disponible.",
    );
  }

  const subtotalCents = slot.priceCents;
  let couponEvaluation: CouponEvaluation | null = null;
  let couponRecord: BookingQuote["coupon"] = null;
  let discountCents = 0;

  if (params.couponCode) {
    const code = normalizeCouponCode(params.couponCode);
    const coupon = await client.coupon.findUnique({ where: { code } });
    const customerRedemptions =
      coupon && params.userId
        ? await client.couponRedemption.count({
            where: { couponId: coupon.id, userId: params.userId },
          })
        : 0;

    couponEvaluation = evaluateCoupon({
      coupon: coupon
        ? {
            code: coupon.code,
            type: coupon.type,
            value: Number(coupon.value),
            minAmountCents: coupon.minAmount ? toCents(coupon.minAmount) : null,
            maxDiscountCents: coupon.maxDiscount ? toCents(coupon.maxDiscount) : null,
            startsAt: coupon.startsAt,
            endsAt: coupon.endsAt,
            maxRedemptions: coupon.maxRedemptions,
            perCustomerLimit: coupon.perCustomerLimit,
            redemptionCount: coupon.redemptionCount,
            isActive: coupon.isActive,
            fieldId: coupon.fieldId,
            ownerId: coupon.ownerId,
          }
        : null,
      subtotalCents,
      customerRedemptions,
      fieldId: field.id,
      facilityOwnerId: field.facility.ownerId,
      now: params.now,
    });

    if (couponEvaluation.ok) {
      discountCents = couponEvaluation.discountCents;
      if (coupon) {
        couponRecord = {
          id: coupon.id,
          code: coupon.code,
          type: coupon.type,
          value: coupon.value.toString(),
        };
      }
    } else {
      throw new ValidationError(couponEvaluation.message);
    }
  }

  const totalCents = Math.max(0, subtotalCents - discountCents);

  return {
    field,
    day,
    slot,
    subtotalCents,
    discountCents,
    totalCents,
    currency: field.facility.currency,
    coupon: couponRecord,
    couponEvaluation,
  };
}

export function priceBreakdownJson(quote: BookingQuote) {
  return {
    subtotalCents: quote.subtotalCents,
    discountCents: quote.discountCents,
    totalCents: quote.totalCents,
    currency: quote.currency,
    isPeak: quote.slot.isPeak,
    lines: quote.slot.priceLines.map((line) => ({
      label: line.label,
      startMinute: line.startMinute,
      endMinute: line.endMinute,
      amountCents: line.amountCents,
      pricePerHourCents: line.pricePerHourCents,
    })),
    couponCode: quote.coupon?.code ?? null,
  } satisfies Prisma.InputJsonObject;
}

export async function computePriceForInterval(params: {
  field: BookableField;
  dateKey: string;
  startMinute: number;
  durationMinutes: number;
}) {
  try {
    return calculatePrice({
      rules: toPricingRuleInputs(params.field.pricingRules),
      dateKey: params.dateKey,
      startMinute: params.startMinute,
      durationMinutes: params.durationMinutes,
      slotMinutes: params.field.slotMinutes,
      currency: params.field.facility.currency,
    });
  } catch (error) {
    if (error instanceof PricingError) throw new ConflictError(error.message);
    throw error;
  }
}

export { getDayAvailability };
