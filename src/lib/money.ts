/**
 * Money helpers.
 *
 * Prices are stored as PostgreSQL decimals with an explicit currency. All
 * arithmetic in the booking engine is done in integer cents to avoid binary
 * floating-point drift.
 */

export type MoneyLike = string | number | { toString(): string } | null | undefined;

export function toCents(value: MoneyLike): number {
  if (value === null || value === undefined) return 0;
  const numeric = typeof value === "number" ? value : Number(value.toString());
  if (!Number.isFinite(numeric)) return 0;
  return Math.round((numeric + Number.EPSILON) * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function fromCentsString(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2);
}

export function formatCents(
  cents: number,
  currency = "MAD",
  locale = "fr-MA",
): string {
  return formatMoney(fromCents(cents), currency, locale);
}

export function formatMoney(
  amount: MoneyLike,
  currency = "MAD",
  locale = "fr-MA",
): string {
  const numeric = typeof amount === "number" ? amount : Number(amount?.toString() ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: "code",
      minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${safe.toFixed(2)} ${currency}`;
  }
}

export const SUPPORTED_CURRENCIES = [
  { code: "MAD", label: "Dirham marocain (MAD)" },
  { code: "EUR", label: "Euro (EUR)" },
  { code: "USD", label: "Dollar américain (USD)" },
] as const;

export function percentOf(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100);
}
