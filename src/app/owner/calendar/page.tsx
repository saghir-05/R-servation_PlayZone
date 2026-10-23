import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus } from "lucide-react";
import { createManualBookingAction } from "@/actions/owner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import {
  formatDateKey,
  formatInstantTime,
  isDateKey,
  localDateKey,
  shiftDateKey,
  zonedMinutesToUtc,
} from "@/lib/dates";
import { requireOwner } from "@/lib/guards";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Calendrier" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OwnerCalendarPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireOwner("/owner/calendar"), searchParams]);
  const dateParam = single(params.date);
  const today = localDateKey(new Date(), "Africa/Casablanca");
  const dateKey = dateParam && isDateKey(dateParam) ? dateParam : today;
  const facilityFilter = single(params.facility);
  const fieldFilter = single(params.field);
  const error = single(params.error);
  const success = single(params.success);

  const fields = await db.field.findMany({
    where: {
      facility: { ownerId: user.ownerId!, ...(facilityFilter ? { id: facilityFilter } : {}) },
      ...(fieldFilter ? { id: fieldFilter } : {}),
    },
    include: {
      sport: { select: { name: true } },
      facility: {
        select: { id: true, name: true, timezone: true, currency: true, openingHours: { orderBy: { dayOfWeek: "asc" } } },
      },
    },
    orderBy: [{ facility: { name: "asc" } }, { name: "asc" }],
  });

  const facilities = await db.facility.findMany({
    where: { ownerId: user.ownerId! },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const dayStarts = fields.map((field) => zonedMinutesToUtc(dateKey, 0, field.facility.timezone));
  const dayEnds = fields.map((field) => zonedMinutesToUtc(shiftDateKey(dateKey, 1), 0, field.facility.timezone));
  const startsAt = dayStarts.length ? new Date(Math.min(...dayStarts.map((d) => d.getTime()))) : zonedMinutesToUtc(dateKey, 0);
  const endsAt = dayEnds.length ? new Date(Math.max(...dayEnds.map((d) => d.getTime()))) : zonedMinutesToUtc(shiftDateKey(dateKey, 1), 0);

  const bookings = await db.booking.findMany({
    where: {
      field: { facility: { ownerId: user.ownerId! } },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      status: { in: ["PENDING", "CONFIRMED", "COMPLETED"] },
    },
    include: {
      field: { select: { id: true, name: true, facility: { select: { timezone: true } } } },
      customer: { select: { name: true } },
    },
    orderBy: { startsAt: "asc" },
  });

  const weekday = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  const hours = fields
    .map((field) => field.facility.openingHours.find((row) => row.dayOfWeek === weekday))
    .filter((row): row is NonNullable<typeof row> => Boolean(row) && !row!.isClosed);

  const openMinute = hours.length ? Math.floor(Math.min(...hours.map((row) => row.opensMinute)) / 60) * 60 : 8 * 60;
  const closeMinute = hours.length ? Math.ceil(Math.max(...hours.map((row) => row.closesMinute)) / 60) * 60 : 23 * 60;
  const slots = Array.from({ length: Math.max(1, (closeMinute - openMinute) / 60) }, (_, index) => openMinute + index * 60);

  const prev = shiftDateKey(dateKey, -1);
  const next = shiftDateKey(dateKey, 1);
  const queryBase = new URLSearchParams();
  if (facilityFilter) queryBase.set("facility", facilityFilter);
  if (fieldFilter) queryBase.set("field", fieldFilter);
  const linkFor = (date: string) => {
    const search = new URLSearchParams(queryBase);
    search.set("date", date);
    return `/owner/calendar?${search.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Planning"
        title="Calendrier"
        description="Visualisez les créneaux de vos terrains et ajoutez une réservation manuelle."
        actions={
          <Button asChild variant="outline">
            <Link href={`/owner/bookings?date=${dateKey}`}>Liste des réservations</Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <Card>
        <CardContent className="flex flex-col gap-4 pt-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="icon" aria-label="Jour précédent">
              <Link href={linkFor(prev)}>
                <ChevronLeft aria-hidden />
              </Link>
            </Button>
            <div className="min-w-44 text-center">
              <p className="text-sm font-bold capitalize text-navy-900">{formatDateKey(dateKey, "fr", "EEEE d MMMM yyyy")}</p>
              <p className="text-[11px] text-navy-400">{dateKey === today ? "Aujourd'hui" : "Journée sélectionnée"}</p>
            </div>
            <Button asChild variant="outline" size="icon" aria-label="Jour suivant">
              <Link href={linkFor(next)}>
                <ChevronRight aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href={linkFor(today)}>Aujourd&apos;hui</Link>
            </Button>
          </div>

          <form action="/owner/calendar" method="get" className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="date" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Date
              </label>
              <Input id="date" name="date" type="date" defaultValue={dateKey} className="h-10 w-40" />
            </div>
            {facilities.length > 1 ? (
              <div>
                <label htmlFor="facility" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                  Établissement
                </label>
                <Select id="facility" name="facility" defaultValue={facilityFilter ?? ""} className="h-10 w-44">
                  <option value="">Tous</option>
                  {facilities.map((facility) => (
                    <option key={facility.id} value={facility.id}>
                      {facility.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            <Button type="submit" size="sm" variant="secondary" className="h-10">
              Afficher
            </Button>
          </form>
        </CardContent>
      </Card>

      {fields.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="size-8" aria-hidden />}
          title="Aucun terrain à afficher"
          description="Créez un terrain pour commencer à planifier vos réservations."
          action={
            <Button asChild>
              <Link href="/owner/fields/new">Créer un terrain</Link>
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-base">Planning · {fields.length} terrain{fields.length > 1 ? "s" : ""}</CardTitle>
            <Badge variant="outline">Fuseau Africa/Casablanca</Badge>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-separate border-spacing-0 text-xs">
                <thead>
                  <tr>
                    <th className="sticky start-0 z-10 min-w-44 border-b border-navy-100 bg-navy-50 px-3 py-2 text-start text-[10px] font-bold uppercase tracking-wide text-navy-500">
                      Terrain
                    </th>
                    {slots.map((minute) => (
                      <th key={minute} className="border-b border-navy-100 bg-navy-50 px-1 py-2 text-center text-[10px] font-semibold text-navy-400">
                        {String(Math.floor(minute / 60)).padStart(2, "0")}:00
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fields.map((field) => {
                    const fieldBookings = bookings.filter((booking) => booking.fieldId === field.id);
                    const timezone = field.facility.timezone;
                    return (
                      <tr key={field.id}>
                        <th className="sticky start-0 z-10 border-b border-navy-100 bg-white px-3 py-2 text-start align-top">
                          <p className="text-xs font-bold text-navy-900">{field.name}</p>
                          <p className="text-[10px] font-medium text-navy-400">
                            {field.facility.name} · {field.sport.name}
                          </p>
                        </th>
                        {slots.map((minute) => {
                          const slotStart = zonedMinutesToUtc(dateKey, minute, timezone);
                          const slotEnd = zonedMinutesToUtc(dateKey, minute + 60, timezone);
                          const booking = fieldBookings.find(
                            (row) => row.startsAt < slotEnd && row.endsAt > slotStart,
                          );
                          const isStart = booking ? formatInstantTime(booking.startsAt, timezone) === formatInstantTime(slotStart, timezone) : false;
                          return (
                            <td
                              key={minute}
                              className={cn(
                                "border-b border-s border-navy-100 p-0.5 align-middle",
                                booking ? "bg-transparent" : "hover:bg-navy-50/60",
                              )}
                              title={booking ? `${booking.reference} · ${booking.customer.name}` : "Créneau libre"}
                            >
                              {booking && isStart ? (
                                <div
                                  className={cn(
                                    "flex h-full min-h-12 flex-col justify-center rounded-lg px-1.5 py-1",
                                    booking.status === "PENDING"
                                      ? "bg-amber-100 text-amber-900"
                                      : booking.status === "COMPLETED"
                                        ? "bg-navy-100 text-navy-600"
                                        : "bg-pitch-100 text-pitch-900",
                                  )}
                                >
                                  <p className="truncate text-[10px] font-bold">{booking.customer.name}</p>
                                  <p className="truncate text-[9px] opacity-70">{booking.reference}</p>
                                  <p className="truncate text-[9px] opacity-70">
                                    {formatCents(Math.round(Number(booking.total) * 100), booking.currency)}
                                  </p>
                                </div>
                              ) : booking ? (
                                <span className="block h-full min-h-12 w-full bg-current opacity-[0.06]" aria-hidden />
                              ) : (
                                <span className="block h-12 w-full" aria-hidden />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center gap-4 border-t border-navy-100 px-4 py-3 text-[11px] text-navy-400">
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-pitch-400" /> Confirmée</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-amber-400" /> En attente</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-navy-300" /> Terminée</span>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="size-4 text-pitch-700" aria-hidden /> Réservation manuelle
          </CardTitle>
          <p className="text-xs text-navy-400">
            Pour les appels et les passages au guichet. La disponibilité et le prix sont recalculés côté serveur.
          </p>
        </CardHeader>
        <CardContent>
          {fields.length === 0 ? (
            <p className="text-sm text-navy-400">Créez d&apos;abord un terrain.</p>
          ) : (
            <form action={createManualBookingAction} className="grid gap-4 md:grid-cols-3">
              <Field label="Terrain" htmlFor="fieldId">
                <Select id="fieldId" name="fieldId" defaultValue={fieldFilter ?? fields[0].id}>
                  {fields.map((field) => (
                    <option key={field.id} value={field.id}>
                      {field.facility.name} — {field.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Date" htmlFor="booking-date">
                <Input id="booking-date" name="date" type="date" defaultValue={dateKey} required />
              </Field>
              <Field label="Heure de début" htmlFor="startTime">
                <Input id="startTime" name="startTime" type="time" step={900} defaultValue="18:00" required />
              </Field>
              <Field label="Durée (minutes)" htmlFor="durationMinutes">
                <Input id="durationMinutes" name="durationMinutes" type="number" min={15} max={480} step={15} defaultValue={60} />
              </Field>
              <Field label="Nom du client" htmlFor="customerName">
                <Input id="customerName" name="customerName" required placeholder="Karim Benali" />
              </Field>
              <Field label="Téléphone" htmlFor="customerPhone">
                <Input id="customerPhone" name="customerPhone" type="tel" required placeholder="+212 6 12 34 56 78" />
              </Field>
              <Field label="E-mail" htmlFor="customerEmail">
                <Input id="customerEmail" name="customerEmail" type="email" required placeholder="client@exemple.com" />
              </Field>
              <Field label="Encaissement" htmlFor="paymentMethod">
                <Select id="paymentMethod" name="paymentMethod" defaultValue="CASH">
                  <option value="CASH">Espèces</option>
                  <option value="CARD">Carte (terminal)</option>
                  <option value="BANK_TRANSFER">Virement</option>
                </Select>
              </Field>
              <Field label="Notes internes" htmlFor="notes">
                <Input id="notes" name="notes" placeholder="Payé en avance, vestiaire 2…" />
              </Field>
              <label className="flex items-center gap-2 text-sm text-navy-700 md:col-span-2">
                <Checkbox name="markPaid" /> Marquer comme payé immédiatement
              </label>
              <div className="flex items-end">
                <SubmitButton className="w-full" pendingLabel="Création…">
                  <CalendarDays aria-hidden /> Enregistrer la réservation
                </SubmitButton>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-navy-400 md:col-span-3">
                <Clock3 className="size-3.5" aria-hidden /> Le client reçoit une notification et un e-mail de confirmation.
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
