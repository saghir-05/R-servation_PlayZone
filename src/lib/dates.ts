import { addDays, format, isValid, parseISO } from "date-fns";
import { ar, enUS, fr, type Locale } from "date-fns/locale";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const MOROCCO_TIMEZONE = "Africa/Casablanca";
export const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE?.trim() || MOROCCO_TIMEZONE;

const LOCALES: Record<string, Locale> = {
  fr,
  en: enUS,
  ar,
};

export function dateLocale(locale = "fr"): Locale {
  return LOCALES[locale] ?? fr;
}

export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function minutesToTime(minutes: number): string {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`;
}

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

export function isDateKey(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return isValid(parseISO(`${value}T12:00:00Z`));
}

/** Local calendar date (yyyy-MM-dd) for a UTC instant in a facility timezone. */
export function localDateKey(date: Date, timezone = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(date, timezone, "yyyy-MM-dd");
}

/** Local wall-clock minutes-since-midnight for a UTC instant. */
export function localMinutes(date: Date, timezone = DEFAULT_TIMEZONE): number {
  return timeToMinutes(formatInTimeZone(date, timezone, "HH:mm"));
}

export function localTimeKey(date: Date, timezone = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(date, timezone, "HH:mm");
}

/**
 * Converts a facility-local date + minute offset into a UTC instant.
 * 2026-06-01 + 1200 in Africa/Casablanca → 2026-06-01T11:00:00.000Z (UTC+1).
 */
export function zonedMinutesToUtc(
  dateKey: string,
  minutes: number,
  timezone = DEFAULT_TIMEZONE,
): Date {
  const safeMinutes = Math.max(0, Math.min(1439, Math.round(minutes)));
  const wallClock = `${dateKey}T${minutesToTime(safeMinutes)}:00`;
  return fromZonedTime(wallClock, timezone);
}

/** 0 = Sunday … 6 = Saturday, independent of server timezone. */
export function weekdayOfDateKey(dateKey: string): number {
  return parseISO(`${dateKey}T12:00:00Z`).getUTCDay();
}

export function shiftDateKey(dateKey: string, days: number): string {
  return format(addDays(parseISO(`${dateKey}T12:00:00Z`), days), "yyyy-MM-dd");
}

export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const from = parseISO(`${fromKey}T12:00:00Z`).getTime();
  const to = parseISO(`${toKey}T12:00:00Z`).getTime();
  return Math.round((to - from) / 86_400_000);
}

export function dateKeyRange(startKey: string, count: number): string[] {
  return Array.from({ length: Math.max(0, count) }, (_, index) => shiftDateKey(startKey, index));
}

export function dateKeyToDate(dateKey: string): Date {
  return parseISO(`${dateKey}T12:00:00Z`);
}

/** "lundi 25 mai 2026" */
export function formatDateKey(
  dateKey: string,
  locale = "fr",
  pattern = "EEEE d MMMM yyyy",
): string {
  return format(dateKeyToDate(dateKey), pattern, { locale: dateLocale(locale) });
}

export function formatDateShort(dateKey: string, locale = "fr"): string {
  return formatDateKey(dateKey, locale, "dd MMM");
}

export function formatInstant(
  date: Date,
  timezone = DEFAULT_TIMEZONE,
  locale = "fr",
  pattern = "EEEE d MMMM yyyy",
): string {
  return formatInTimeZone(date, timezone, pattern, { locale: dateLocale(locale) });
}

export function formatInstantTime(date: Date, timezone = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(date, timezone, "HH:mm");
}

export function formatDateTime(
  date: Date,
  timezone = DEFAULT_TIMEZONE,
  locale = "fr",
): string {
  return formatInTimeZone(date, timezone, "d MMM yyyy · HH:mm", {
    locale: dateLocale(locale),
  });
}

export function formatDayLabel(dateKey: string, locale = "fr"): string {
  return formatDateKey(dateKey, locale, "EEE d MMM");
}

export function formatMonthLabel(monthKey: string, locale = "fr"): string {
  // monthKey = yyyy-MM
  return format(parseISO(`${monthKey}-01T12:00:00Z`), "MMMM yyyy", {
    locale: dateLocale(locale),
  });
}

export function monthKeyOf(date: Date, timezone = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(date, timezone, "yyyy-MM");
}

export function startOfMonthKey(monthKey: string): string {
  return `${monthKey}-01`;
}

export function monthGrid(monthKey: string): string[][] {
  const first = parseISO(`${monthKey}-01T12:00:00Z`);
  const firstWeekday = (first.getUTCDay() + 6) % 7; // Monday first
  const start = addDays(first, -firstWeekday);
  const weeks: string[][] = [];
  for (let week = 0; week < 6; week += 1) {
    weeks.push(
      Array.from({ length: 7 }, (_, day) =>
        format(addDays(start, week * 7 + day), "yyyy-MM-dd"),
      ),
    );
  }
  return weeks;
}

export function relativeDayLabel(dateKey: string, today: string, locale = "fr"): string {
  const diff = daysBetweenKeys(today, dateKey);
  if (diff === 0) return locale === "ar" ? "اليوم" : locale === "en" ? "Today" : "Aujourd'hui";
  if (diff === 1) return locale === "ar" ? "غدًا" : locale === "en" ? "Tomorrow" : "Demain";
  if (diff === -1) return locale === "ar" ? "أمس" : locale === "en" ? "Yesterday" : "Hier";
  return formatDayLabel(dateKey, locale);
}
