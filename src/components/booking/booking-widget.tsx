"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, Clock3, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

type DayOption = { key: string; dayShort: string; dayNumber: string; monthShort: string };

type Slot = {
  startMinute: number;
  endMinute: number;
  startsAt: string;
  endsAt: string;
  available: boolean;
  priceCents: number;
  isPeak: boolean;
  reason: string | null;
};

type AvailabilityResponse = {
  date: string;
  durationMinutes: number;
  slotMinutes: number;
  currency: string;
  opening: {
    opensMinute: number | null;
    closesMinute: number | null;
    isClosed: boolean;
    reason: string | null;
  };
  slots: Slot[];
  error?: string;
};

const REASON_LABELS: Record<string, string> = {
  PAST: "Passé",
  TOO_SOON: "Trop tard",
  BOOKED: "Réservé",
  BLOCKED: "Bloqué",
  NO_PRICE: "—",
  OUTSIDE_HOURS: "Fermé",
};

function minuteLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function BookingWidget({
  fieldId,
  initialDate,
  days,
  slotMinutes,
  minDurationMinutes,
  maxDurationMinutes,
  currency,
  depositPercent,
  requireDepositOnline,
  allowPayAtVenue,
}: {
  fieldId: string;
  initialDate: string;
  days: DayOption[];
  slotMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  currency: string;
  depositPercent: number;
  requireDepositOnline: boolean;
  allowPayAtVenue: boolean;
}) {
  const durations = useMemo(() => {
    const list: number[] = [];
    for (let value = minDurationMinutes; value <= maxDurationMinutes; value += slotMinutes) {
      list.push(value);
    }
    return list.length > 0 ? list : [slotMinutes];
  }, [minDurationMinutes, maxDurationMinutes, slotMinutes]);

  const [date, setDate] = useState(initialDate);
  const [duration, setDuration] = useState(durations[0] ?? slotMinutes);
  const [data, setData] = useState<AvailabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Slot | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSelected(null);
    try {
      const response = await fetch(
        `/api/availability?fieldId=${encodeURIComponent(fieldId)}&date=${date}&duration=${duration}`,
        { cache: "no-store" },
      );
      const json = (await response.json()) as AvailabilityResponse;
      if (!response.ok) throw new Error(json.error ?? "Disponibilités indisponibles.");
      setData(json);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Erreur de chargement.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [fieldId, date, duration]);

  useEffect(() => {
    void load();
  }, [load]);

  const availableCount = data?.slots.filter((slot) => slot.available).length ?? 0;

  return (
    <div className="surface overflow-hidden">
      <div className="border-b border-navy-100 bg-navy-50/60 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-navy-900">Réserver ce terrain</h2>
          <Badge variant="green">{availableCount} créneaux</Badge>
        </div>
        <p className="mt-1 text-xs text-navy-500">Disponibilités et tarifs calculés en temps réel.</p>
      </div>

      <div className="space-y-5 p-5">
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-navy-600">
            <CalendarDays className="size-3.5 text-navy-400" aria-hidden /> Date
          </div>
          <div className="scrollbar-thin -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {days.map((day) => (
              <button
                key={day.key}
                type="button"
                onClick={() => setDate(day.key)}
                aria-pressed={date === day.key}
                className={cn(
                  "flex min-w-13 shrink-0 flex-col items-center rounded-xl border px-2.5 py-2 transition",
                  date === day.key
                    ? "border-navy-900 bg-navy-900 text-white"
                    : "border-navy-200 bg-white text-navy-600 hover:border-navy-300",
                )}
              >
                <span className="text-[10px] font-semibold uppercase opacity-70">{day.dayShort}</span>
                <span className="text-sm font-bold">{day.dayNumber}</span>
                <span className="text-[9px] uppercase opacity-60">{day.monthShort}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-navy-600">
            <Clock3 className="size-3.5 text-navy-400" aria-hidden /> Durée
          </div>
          <div className="flex flex-wrap gap-1.5">
            {durations.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setDuration(value)}
                aria-pressed={duration === value}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                  duration === value
                    ? "border-navy-900 bg-navy-900 text-white"
                    : "border-navy-200 bg-white text-navy-600 hover:border-navy-300",
                )}
              >
                {value >= 60 ? `${value / 60} h${value % 60 ? ` ${value % 60}` : ""}` : `${value} min`}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-navy-600">Créneaux disponibles</span>
            {data?.opening.opensMinute != null && data.opening.closesMinute != null ? (
              <span className="text-[10px] text-navy-400">
                {minuteLabel(data.opening.opensMinute)} – {minuteLabel(data.opening.closesMinute)}
              </span>
            ) : null}
          </div>

          {loading ? (
            <div className="grid grid-cols-3 gap-1.5">
              {Array.from({ length: 9 }).map((_, index) => (
                <div key={index} className="skeleton h-11 rounded-lg" />
              ))}
            </div>
          ) : error ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
          ) : data && data.slots.length === 0 ? (
            <p className="rounded-lg bg-navy-50 px-3 py-3 text-center text-xs text-navy-500">
              {data.opening.reason ?? "Aucun créneau pour cette date."}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {data?.slots.map((slot) => (
                <button
                  key={slot.startMinute}
                  type="button"
                  disabled={!slot.available}
                  onClick={() => setSelected(slot)}
                  aria-pressed={selected?.startMinute === slot.startMinute}
                  title={
                    slot.available
                      ? `${formatCents(slot.priceCents, currency)}${slot.isPeak ? " · heure de pointe" : ""}`
                      : REASON_LABELS[slot.reason ?? ""] ?? "Indisponible"
                  }
                  className={cn(
                    "relative flex h-11 flex-col items-center justify-center rounded-lg border text-xs font-semibold transition",
                    selected?.startMinute === slot.startMinute
                      ? "border-pitch-500 bg-pitch-500 text-navy-950"
                      : slot.available
                        ? "border-navy-200 bg-white text-navy-700 hover:border-pitch-400 hover:bg-pitch-50"
                        : "cursor-not-allowed border-navy-100 bg-navy-50 text-navy-300 line-through",
                  )}
                >
                  {minuteLabel(slot.startMinute)}
                  {slot.isPeak && slot.available ? (
                    <Zap className="absolute end-1 top-1 size-2.5 text-amber-500" aria-hidden />
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </div>

        {selected ? (
          <div className="rounded-xl border border-pitch-200 bg-pitch-50/60 p-3.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-navy-800">
                {minuteLabel(selected.startMinute)} – {minuteLabel(selected.endMinute)}
              </span>
              <span className="font-extrabold text-navy-900">
                {formatCents(selected.priceCents, currency)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-navy-500">
              {selected.isPeak ? "Tarif heure de pointe" : "Tarif heure creuse"}
              {depositPercent > 0
                ? ` · acompte de ${depositPercent} %${requireDepositOnline ? " requis en ligne" : ""}`
                : ""}
              {allowPayAtVenue ? " · paiement sur place possible" : ""}
            </p>
          </div>
        ) : null}

        <Button
          asChild
          size="lg"
          className={cn("w-full", !selected && "pointer-events-none opacity-50")}
        >
          <Link
            href={
              selected
                ? `/booking/${fieldId}?date=${date}&start=${minuteLabel(selected.startMinute)}&duration=${duration}`
                : `/booking/${fieldId}?date=${date}&duration=${duration}`
            }
            aria-disabled={!selected}
          >
            Continuer
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        </Button>

        <p className="text-center text-[11px] leading-relaxed text-navy-400">
          Aucun débit immédiat sans confirmation. Annulation gratuite selon la politique de
          l&apos;établissement.
        </p>
      </div>
    </div>
  );
}
