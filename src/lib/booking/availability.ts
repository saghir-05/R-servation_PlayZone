import {
  DEFAULT_TIMEZONE,
  daysBetweenKeys,
  localDateKey,
  localMinutes,
  shiftDateKey,
  weekdayOfDateKey,
  zonedMinutesToUtc,
} from "@/lib/dates";
import {
  calculatePrice,
  PricingError,
  type PriceLine,
  type PricingRuleInput,
} from "@/lib/booking/pricing";

export type ExceptionKind = "CLOSURE" | "MAINTENANCE" | "BLOCKED_SLOT" | "SPECIAL_HOURS";

export type OpeningHoursInput = {
  dayOfWeek: number;
  opensMinute: number;
  closesMinute: number;
  isClosed: boolean;
};

export type AvailabilityExceptionInput = {
  id: string;
  fieldId: string | null;
  type: ExceptionKind;
  startsAt: Date;
  endsAt: Date;
  startMinute?: number | null;
  endMinute?: number | null;
  reason?: string | null;
};

export type BookingIntervalInput = {
  id?: string;
  startsAt: Date;
  endsAt: Date;
  status?: string;
};

export type SlotUnavailableReason =
  | "PAST"
  | "TOO_SOON"
  | "BOOKED"
  | "BLOCKED"
  | "NO_PRICE"
  | "OUTSIDE_HOURS";

export type Slot = {
  startMinute: number;
  endMinute: number;
  startsAt: string;
  endsAt: string;
  available: boolean;
  reason?: SlotUnavailableReason;
  priceCents: number;
  priceLines: PriceLine[];
  isPeak: boolean;
  currency: string;
};

export type DayAvailability = {
  dateKey: string;
  timezone: string;
  isClosed: boolean;
  closedReason?:
    | "PAST"
    | "TOO_FAR"
    | "CLOSED_DAY"
    | "NO_OPENING_HOURS"
    | "FULLY_BLOCKED"
    | "INVALID_DATE";
  message?: string;
  opening: { opensMinute: number; closesMinute: number } | null;
  slots: Slot[];
};

export function intervalsOverlap(
  aStart: Date | string | number,
  aEnd: Date | string | number,
  bStart: Date | string | number,
  bEnd: Date | string | number,
): boolean {
  const as = new Date(aStart).getTime();
  const ae = new Date(aEnd).getTime();
  const bs = new Date(bStart).getTime();
  const be = new Date(bEnd).getTime();
  return as < be && ae > bs;
}

/**
 * Database-level protection also exists (trigger + advisory lock), but the
 * engine pre-checks to produce a friendly error before writing.
 */
export function findBookingConflict(
  bookings: BookingIntervalInput[],
  start: Date,
  end: Date,
  bufferMinutes = 0,
): BookingIntervalInput | null {
  const bufferMs = Math.max(0, bufferMinutes) * 60_000;
  const bufferedStart = new Date(start.getTime() - bufferMs);
  const bufferedEnd = new Date(end.getTime() + bufferMs);

  return (
    bookings.find(
      (booking) =>
        (booking.status === undefined ||
          booking.status === "PENDING" ||
          booking.status === "CONFIRMED") &&
        intervalsOverlap(
          booking.startsAt,
          booking.endsAt,
          bufferedStart,
          bufferedEnd,
        ),
    ) ?? null
  );
}

function exceptionMinutesForDay(
  exception: AvailabilityExceptionInput,
  dateKey: string,
  timezone: string,
): { startMinute: number; endMinute: number; fullDay: boolean } | null {
  const dayStart = zonedMinutesToUtc(dateKey, 0, timezone).getTime();
  const dayEnd = zonedMinutesToUtc(shiftDateKey(dateKey, 1), 0, timezone).getTime();
  const start = exception.startsAt.getTime();
  const end = exception.endsAt.getTime();

  if (end <= dayStart || start >= dayEnd) return null;

  const fullDay = start <= dayStart && end >= dayEnd;

  if (exception.type === "SPECIAL_HOURS" && exception.startMinute != null && exception.endMinute != null) {
    return {
      startMinute: Math.max(0, Math.min(1440, exception.startMinute)),
      endMinute: Math.max(0, Math.min(1440, exception.endMinute)),
      fullDay: false,
    };
  }

  const startMinute = start <= dayStart ? 0 : Math.max(0, localMinutes(exception.startsAt, timezone));
  const endMinute = end >= dayEnd ? 1440 : Math.min(1440, localMinutes(exception.endsAt, timezone));

  if (endMinute <= startMinute) {
    // Defensive: malformed or zero-length exception.
    return fullDay ? { startMinute: 0, endMinute: 1440, fullDay: true } : null;
  }

  return { startMinute, endMinute, fullDay };
}

/**
 * Computes bookable slots for one facility-local day.
 *
 * Everything is calculated server-side from opening hours, exceptions,
 * confirmed/pending bookings and pricing rules. Client inputs are limited to
 * field, date, start and duration and are always re-validated.
 */
export function getDayAvailability(params: {
  dateKey: string;
  timezone?: string;
  openingHours: OpeningHoursInput[];
  exceptions: AvailabilityExceptionInput[];
  bookings: BookingIntervalInput[];
  pricingRules: PricingRuleInput[];
  durationMinutes?: number;
  slotMinutes?: number;
  now?: Date;
  minAdvanceMinutes?: number;
  maxAdvanceDays?: number;
  bufferMinutes?: number;
  currency?: string;
}): DayAvailability {
  const {
    dateKey,
    timezone = DEFAULT_TIMEZONE,
    openingHours,
    exceptions,
    bookings,
    pricingRules,
    slotMinutes = 60,
    now = new Date(),
    minAdvanceMinutes = 60,
    maxAdvanceDays = 60,
    bufferMinutes = 0,
    currency = "MAD",
  } = params;

  const durationMinutes = params.durationMinutes ?? slotMinutes;

  const empty = (reason: DayAvailability["closedReason"], message: string): DayAvailability => ({
    dateKey,
    timezone,
    isClosed: true,
    closedReason: reason,
    message,
    opening: null,
    slots: [],
  });

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || Number.isNaN(new Date(`${dateKey}T12:00:00Z`).getTime())) {
    return empty("INVALID_DATE", "Date invalide.");
  }

  const today = localDateKey(now, timezone);
  const dayOffset = daysBetweenKeys(today, dateKey);

  if (dayOffset < 0) return empty("PAST", "Cette date est déjà passée.");
  if (dayOffset > maxAdvanceDays) {
    return empty("TOO_FAR", `Les réservations sont ouvertes jusqu'à ${maxAdvanceDays} jours à l'avance.`);
  }

  const weekday = weekdayOfDateKey(dateKey);
  const dayHours = openingHours.find((row) => row.dayOfWeek === weekday);

  const dayExceptions = exceptions
    .map((exception) => ({
      exception,
      range: exceptionMinutesForDay(exception, dateKey, timezone),
    }))
    .filter(
      (entry): entry is { exception: AvailabilityExceptionInput; range: { startMinute: number; endMinute: number; fullDay: boolean } } =>
        entry.range !== null,
    );

  // Special hours override the recurring schedule for this date.
  const special = dayExceptions.filter((entry) => entry.exception.type === "SPECIAL_HOURS");
  let opening: { opensMinute: number; closesMinute: number } | null = null;

  if (special.length > 0) {
    const opens = Math.min(...special.map((entry) => entry.range.startMinute));
    const closes = Math.max(...special.map((entry) => entry.range.endMinute));
    if (closes > opens) opening = { opensMinute: opens, closesMinute: closes };
  } else if (dayHours && !dayHours.isClosed && dayHours.closesMinute > dayHours.opensMinute) {
    opening = { opensMinute: dayHours.opensMinute, closesMinute: dayHours.closesMinute };
  } else if (!dayHours) {
    return empty("NO_OPENING_HOURS", "Aucun horaire d'ouverture n'est configuré pour ce jour.");
  }

  if (!opening) {
    return empty("CLOSED_DAY", "L'établissement est fermé ce jour-là.");
  }

  const fullClosure = dayExceptions.find(
    (entry) =>
      (entry.exception.type === "CLOSURE" || entry.exception.type === "MAINTENANCE") &&
      entry.range.fullDay,
  );

  if (fullClosure) {
    return empty(
      "FULLY_BLOCKED",
      fullClosure.exception.reason || "L'établissement est exceptionnellement fermé ce jour-là.",
    );
  }

  const blocking = dayExceptions.filter(
    (entry) => entry.exception.type !== "SPECIAL_HOURS" && !entry.range.fullDay,
  );

  const slots: Slot[] = [];
  const step = Math.max(15, slotMinutes);
  const latestStart = opening.closesMinute - durationMinutes;
  const leadTime = new Date(now.getTime() + Math.max(0, minAdvanceMinutes) * 60_000);

  for (let startMinute = opening.opensMinute; startMinute <= latestStart; startMinute += step) {
    const endMinute = startMinute + durationMinutes;
    const startsAt = zonedMinutesToUtc(dateKey, startMinute, timezone);
    const endsAtDate = endMinute >= 1440
      ? zonedMinutesToUtc(shiftDateKey(dateKey, 1), endMinute - 1440, timezone)
      : zonedMinutesToUtc(dateKey, endMinute, timezone);

    let reason: SlotUnavailableReason | undefined;

    if (startsAt < leadTime) {
      reason = "TOO_SOON";
    } else if (
      blocking.some((entry) =>
        intervalsOverlap(
          startsAt,
          endsAtDate,
          zonedMinutesToUtc(dateKey, entry.range.startMinute, timezone),
          entry.range.endMinute >= 1440
            ? zonedMinutesToUtc(shiftDateKey(dateKey, 1), 0, timezone)
            : zonedMinutesToUtc(dateKey, entry.range.endMinute, timezone),
        ),
      )
    ) {
      reason = "BLOCKED";
    } else if (findBookingConflict(bookings, startsAt, endsAtDate, bufferMinutes)) {
      reason = "BOOKED";
    }

    let priceCents = 0;
    let priceLines: PriceLine[] = [];
    let isPeak = false;

    try {
      const price = calculatePrice({
        rules: pricingRules,
        dateKey,
        startMinute,
        durationMinutes,
        slotMinutes: step,
        currency,
      });
      priceCents = price.totalCents;
      priceLines = price.lines;
      isPeak = price.isPeak;
    } catch (error) {
      if (error instanceof PricingError) {
        reason = reason ?? "NO_PRICE";
      } else {
        throw error;
      }
    }

    slots.push({
      startMinute,
      endMinute,
      startsAt: startsAt.toISOString(),
      endsAt: endsAtDate.toISOString(),
      available: reason === undefined,
      reason,
      priceCents,
      priceLines,
      isPeak,
      currency,
    });

    // Safety cap for oddly configured schedules.
    if (slots.length >= 96) break;
  }

  if (slots.length === 0) {
    return empty(
      "CLOSED_DAY",
      "Aucun créneau ne correspond à cette durée dans les horaires d'ouverture.",
    );
  }

  return {
    dateKey,
    timezone,
    isClosed: false,
    opening,
    slots,
  };
}

export const SLOT_REASON_LABELS: Record<SlotUnavailableReason, string> = {
  PAST: "Créneau passé",
  TOO_SOON: "Trop tard pour réserver",
  BOOKED: "Déjà réservé",
  BLOCKED: "Indisponible",
  NO_PRICE: "Tarif indisponible",
  OUTSIDE_HOURS: "Hors horaires",
};
