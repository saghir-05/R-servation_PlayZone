import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Filter, Search } from "lucide-react";
import { updateBookingStatusAction } from "@/actions/admin";
import { cancelBookingAction } from "@/actions/customer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { formatInstant, isDateKey, shiftDateKey, zonedMinutesToUtc } from "@/lib/dates";
import { requireAdmin } from "@/lib/guards";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Réservations" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const STATUSES = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"] as const;

export default async function AdminBookingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("/admin/bookings");
  const params = await searchParams;
  const error = single(params.error);
  const success = single(params.success);
  const q = single(params.q)?.trim();
  const status = single(params.status);
  const date = single(params.date);
  const page = Math.max(1, Number(single(params.page)) || 1);
  const pageSize = 25;

  const dateStart = date && isDateKey(date) ? zonedMinutesToUtc(date, 0) : null;
  const dateEnd = date && dateStart ? zonedMinutesToUtc(shiftDateKey(date, 1), 0) : null;

  const where = {
    ...(status && STATUSES.includes(status as (typeof STATUSES)[number])
      ? { status: status as (typeof STATUSES)[number] }
      : {}),
    ...(dateStart && dateEnd ? { startsAt: { gte: dateStart, lt: dateEnd } } : {}),
    ...(q
      ? {
          OR: [
            { reference: { contains: q, mode: "insensitive" as const } },
            { customerName: { contains: q, mode: "insensitive" as const } },
            { customerEmail: { contains: q, mode: "insensitive" as const } },
            { field: { name: { contains: q, mode: "insensitive" as const } } },
            { field: { facility: { name: { contains: q, mode: "insensitive" as const } } } },
          ],
        }
      : {}),
  };

  const [bookings, total, aggregates] = await Promise.all([
    db.booking.findMany({
      where,
      include: {
        field: { include: { facility: { select: { name: true, timezone: true, currency: true } } } },
        customer: { select: { name: true, email: true } },
        payments: { select: { id: true, status: true, amount: true } },
      },
      orderBy: { startsAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.booking.count({ where }),
    db.booking.aggregate({
      where: { status: { in: ["CONFIRMED", "COMPLETED"] } },
      _sum: { total: true, amountPaid: true },
      _count: { _all: true },
    }),
  ]);

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const buildPage = (target: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "page") continue;
      if (Array.isArray(value)) value.forEach((item) => search.append(key, item));
      else if (value) search.set(key, value);
    }
    search.set("page", String(target));
    return `/admin/bookings?${search.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Opérations"
        title="Réservations"
        description="Toutes les réservations de la plateforme, tous établissements confondus."
        actions={
          <Button asChild variant="outline">
            <Link href="/owner/calendar">
              <CalendarDays aria-hidden /> Calendrier gérant
            </Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Réservations actives" value={aggregates._count._all} hint="confirmées ou terminées" />
        <StatCard label="Montant réservé" value={formatCents(toCents(aggregates._sum.total))} hint="toutes périodes" />
        <StatCard label="Encaissé" value={formatCents(toCents(aggregates._sum.amountPaid))} hint="net des remboursements" />
      </div>

      <Card>
        <CardContent className="pt-5">
          <form action="/admin/bookings" method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div className="lg:col-span-2">
              <label htmlFor="q" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Recherche
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-400" aria-hidden />
                <Input id="q" name="q" defaultValue={q ?? ""} placeholder="Référence, client, terrain…" className="h-10 ps-9" />
              </div>
            </div>
            <div>
              <label htmlFor="status" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Statut
              </label>
              <Select id="status" name="status" defaultValue={status ?? ""} className="h-10">
                <option value="">Tous</option>
                {STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="date" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Date
              </label>
              <Input id="date" name="date" type="date" defaultValue={date ?? ""} className="h-10" />
            </div>
            <Button type="submit" size="sm" className="h-10">
              <Filter aria-hidden /> Filtrer
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          {bookings.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<CalendarDays className="size-8" aria-hidden />}
                title="Aucune réservation trouvée"
                description="Ajustez les filtres de recherche."
              />
            </div>
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Référence</TH>
                  <TH>Créneau</TH>
                  <TH>Terrain</TH>
                  <TH>Client</TH>
                  <TH>Statut</TH>
                  <TH className="text-end">Total</TH>
                  <TH className="text-end">Payé</TH>
                  <TH className="text-end">Actions</TH>
                </tr>
              </THead>
              <TBody>
                {bookings.map((booking) => {
                  const timezone = booking.field.facility.timezone;
                  return (
                    <TR key={booking.id}>
                      <TD>
                        <p className="font-mono text-[11px] font-semibold text-navy-800">{booking.reference}</p>
                        <p className="text-[10px] text-navy-400">
                          {booking.source === "MANUAL" ? "Manuelle" : "En ligne"} ·{" "}
                          {formatInstant(booking.createdAt, timezone, "fr", "d MMM")}
                        </p>
                      </TD>
                      <TD>
                        <p className="text-xs font-semibold text-navy-800">
                          {formatInstant(booking.startsAt, timezone, "fr", "EEE d MMM yyyy")}
                        </p>
                        <p className="text-[10px] text-navy-400">
                          {formatInstant(booking.startsAt, timezone, "fr", "HH:mm")}–
                          {formatInstant(booking.endsAt, timezone, "fr", "HH:mm")}
                        </p>
                      </TD>
                      <TD>
                        <p className="text-xs font-semibold text-navy-800">{booking.field.name}</p>
                        <p className="text-[10px] text-navy-400">{booking.field.facility.name}</p>
                      </TD>
                      <TD>
                        <p className="text-xs font-semibold text-navy-800">{booking.customerName}</p>
                        <p className="text-[10px] text-navy-400">{booking.customerEmail}</p>
                      </TD>
                      <TD>
                        <StatusBadge status={booking.status} />
                      </TD>
                      <TD className="text-end text-xs font-bold text-navy-900">
                        {formatCents(toCents(booking.total), booking.currency)}
                      </TD>
                      <TD className="text-end text-xs text-navy-500">
                        {formatCents(toCents(booking.amountPaid), booking.currency)}
                      </TD>
                      <TD>
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          {["CONFIRMED", "COMPLETED"].includes(booking.status) ? (
                            <form action={updateBookingStatusAction}>
                              <input type="hidden" name="bookingId" value={booking.id} />
                              <input type="hidden" name="status" value={booking.status === "COMPLETED" ? "NO_SHOW" : "COMPLETED"} />
                              <SubmitButton size="sm" variant="ghost" className="h-8 px-2 text-[10px]" pendingLabel="…">
                                {booking.status === "COMPLETED" ? "Absence" : "Terminer"}
                              </SubmitButton>
                            </form>
                          ) : null}
                          {["PENDING", "CONFIRMED"].includes(booking.status) ? (
                            <details className="relative">
                              <summary className="inline-flex h-8 cursor-pointer list-none items-center rounded-full px-2 text-[10px] font-semibold text-red-600 hover:bg-red-50">
                                Annuler
                              </summary>
                              <form
                                action={cancelBookingAction}
                                className="absolute end-0 z-20 mt-1 w-64 space-y-2 rounded-2xl border border-navy-100 bg-white p-3 shadow-[var(--shadow-lift)]"
                              >
                                <input type="hidden" name="bookingId" value={booking.id} />
                                <input type="hidden" name="returnTo" value="/admin/bookings" />
                                <input type="hidden" name="reason" value="Annulation administrative" />
                                <p className="text-xs font-semibold text-navy-700">Annuler {booking.reference} ?</p>
                                <p className="text-[10px] text-navy-400">
                                  Un remboursement sera initié si un paiement a été encaissé.
                                </p>
                                <SubmitButton size="sm" variant="danger" className="w-full" pendingLabel="Annulation…">
                                  Confirmer
                                </SubmitButton>
                              </form>
                            </details>
                          ) : null}
                        </div>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-navy-100 px-4 py-3">
            <p className="text-[11px] text-navy-400">
              {total} réservation{total > 1 ? "s" : ""} · page {page} / {pages}
            </p>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={buildPage(page - 1)}>Précédent</Link>
                </Button>
              ) : null}
              {page < pages ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={buildPage(page + 1)}>Suivant</Link>
                </Button>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
