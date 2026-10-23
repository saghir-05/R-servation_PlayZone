/**
 * Pure pricing engine.
 *
 * Rules are expressed in facility-local minutes (0–1440) and cents. The
 * engine never reads client-provided prices: the server recomputes the total
 * from the field's PricingRule rows at confirmation time.
 */

export type PricingRuleInput = {
  id: string;
  label: string;
  dayOfWeek: number | null;
  startMinute: number;
  endMinute: number;
  pricePerHourCents: number;
  priority: number;
  isPeak: boolean;
  validFrom?: Date | string | null;
  validTo?: Date | string | null;
  isActive?: boolean;
};

export type PriceLine = {
  startMinute: number;
  endMinute: number;
  durationMinutes: number;
  ruleId: string;
  label: string;
  pricePerHourCents: number;
  amountCents: number;
  isPeak: boolean;
};

export type PriceResult = {
  subtotalCents: number;
  totalCents: number;
  currency: string;
  isPeak: boolean;
  lines: PriceLine[];
};

export class PricingError extends Error {
  readonly code: string;

  constructor(message = "Aucun tarif n'est configuré pour ce créneau.", code = "NO_PRICING_RULE") {
    super(message);
    this.name = "PricingError";
    this.code = code;
  }
}

function dateKeyOf(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function ruleMatches(
  rule: PricingRuleInput,
  dateKey: string,
  weekday: number,
  startMinute: number,
  endMinute: number,
): boolean {
  if (rule.isActive === false) return false;
  if (rule.dayOfWeek !== null && rule.dayOfWeek !== weekday) return false;
  if (startMinute < rule.startMinute || endMinute > rule.endMinute) return false;

  const from = dateKeyOf(rule.validFrom);
  const to = dateKeyOf(rule.validTo);
  if (from && dateKey < from) return false;
  if (to && dateKey > to) return false;
  return true;
}

/**
 * Picks the most specific applicable rule.
 * Priority wins, then day-specific over wildcard, then the narrower window.
 */
function pickRule(
  rules: PricingRuleInput[],
  dateKey: string,
  weekday: number,
  startMinute: number,
  endMinute: number,
): PricingRuleInput | null {
  const candidates = rules.filter((rule) =>
    ruleMatches(rule, dateKey, weekday, startMinute, endMinute),
  );
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const aSpecificDay = a.dayOfWeek !== null ? 1 : 0;
    const bSpecificDay = b.dayOfWeek !== null ? 1 : 0;
    if (bSpecificDay !== aSpecificDay) return bSpecificDay - aSpecificDay;
    const aWidth = a.endMinute - a.startMinute;
    const bWidth = b.endMinute - b.startMinute;
    if (aWidth !== bWidth) return aWidth - bWidth;
    return a.id.localeCompare(b.id);
  });

  return candidates[0] ?? null;
}

/**
 * Calculates a booking subtotal by splitting the requested interval at every
 * rule boundary, then pricing each resulting segment. Supports peak/off-peak,
 * weekday/weekend, multi-hour bookings and future-dated rule changes.
 */
export function calculatePrice(params: {
  rules: PricingRuleInput[];
  dateKey: string;
  startMinute: number;
  durationMinutes: number;
  slotMinutes?: number;
  currency?: string;
}): PriceResult {
  const { rules, dateKey, startMinute, durationMinutes, currency = "MAD" } = params;

  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    throw new PricingError("Durée de réservation invalide.", "INVALID_DURATION");
  }

  const endMinute = startMinute + durationMinutes;
  if (startMinute < 0 || endMinute > 1440) {
    throw new PricingError("Le créneau dépasse la journée.", "OUT_OF_DAY");
  }

  const weekday = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  const activeRules = rules.filter((rule) => rule.isActive !== false);

  // Collect boundaries from all rules that could apply to this interval.
  const boundaries = new Set<number>([startMinute, endMinute]);
  for (const rule of activeRules) {
    if (rule.startMinute > startMinute && rule.startMinute < endMinute) {
      boundaries.add(rule.startMinute);
    }
    if (rule.endMinute > startMinute && rule.endMinute < endMinute) {
      boundaries.add(rule.endMinute);
    }
  }

  const sorted = [...boundaries].sort((a, b) => a - b);
  const segments: PriceLine[] = [];

  for (let index = 0; index < sorted.length - 1; index += 1) {
    const segmentStart = sorted[index];
    const segmentEnd = sorted[index + 1];
    if (segmentEnd <= segmentStart) continue;

    const rule = pickRule(activeRules, dateKey, weekday, segmentStart, segmentEnd);
    if (!rule) {
      throw new PricingError(
        `Aucun tarif ne couvre le créneau ${Math.floor(segmentStart / 60)}h–${Math.floor(segmentEnd / 60)}h.`,
      );
    }

    const minutes = segmentEnd - segmentStart;
    const amountCents = Math.round((rule.pricePerHourCents * minutes) / 60);

    const previous = segments[segments.length - 1];
    if (
      previous &&
      previous.ruleId === rule.id &&
      previous.endMinute === segmentStart &&
      previous.pricePerHourCents === rule.pricePerHourCents
    ) {
      previous.endMinute = segmentEnd;
      previous.durationMinutes += minutes;
      previous.amountCents += amountCents;
    } else {
      segments.push({
        startMinute: segmentStart,
        endMinute: segmentEnd,
        durationMinutes: minutes,
        ruleId: rule.id,
        label: rule.label,
        pricePerHourCents: rule.pricePerHourCents,
        amountCents,
        isPeak: rule.isPeak,
      });
    }
  }

  if (segments.length === 0) {
    throw new PricingError();
  }

  const subtotalCents = segments.reduce((sum, line) => sum + line.amountCents, 0);

  return {
    subtotalCents,
    totalCents: subtotalCents,
    currency,
    isPeak: segments.some((line) => line.isPeak),
    lines: segments,
  };
}

/** Lowest hourly price configured for a field (used on cards and listings). */
export function minimumPricePerHourCents(rules: PricingRuleInput[]): number | null {
  const active = rules.filter((rule) => rule.isActive !== false);
  if (active.length === 0) return null;
  return Math.min(...active.map((rule) => rule.pricePerHourCents));
}
