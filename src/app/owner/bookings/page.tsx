import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Download, Filter, Search } from "lucide-react";
import { cancelBookingAction } from "@/actions/customer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatusBadge } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { db } from "@/lib/db";
import { formatInstant, formatInstantTime, isDateKey, shiftDateKey, zonedMinutesToUtc } from "@/lib/dates";
import { requireOwner } from "@/lib/guards";
import { formatCents } from "@/lib/money";

export const metadata: Metadata = { title: "Réservations" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const STATUSES = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"] as const;

export default async function OwnerBookingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireOwner("/owner/bookings"), searchParams]);
  const success = single(params.success);
  const error = single(params.error);
  const status = single(params.status);
  const q = single(params.q)?.trim();
  const date = single(params.date);
  const fieldId = single(params.field);
  const page = Math.max(1, Number(single(params.page)) || 1);
  const pageSize = 25;

  const dateStart = date && isDateKey(date) ? zonedMinutesToUtc(date, 0) : null;
  const dateEnd = date && dateStart ? zonedMinutesToUtc(shiftDateKey(date, 1), 0) : null;

  const where = {
    field: { facility: { ownerId: user.ownerId! }, ...(fieldId ? { id: fieldId } : {}) },
    ...(status && STATUSES.includes(status as (typeof STATUSES)[number]) ? { status: status as (typeof STATUSES)[number] } : {}),
    ...(dateStart && dateEnd ? { startsAt: { gte: dateStart, lt: dateEnd } } : {}),
    ...(q
      ? {
          OR: [
            { reference: { contains: q, mode: "insensitive" as const } },
            { customerName: { contains: q, mode: "insensitive" as const } },
            { customerEmail: { contains: q, mode: "insensitive" as const } },
            { customerPhone: { contains: q } },
          ],
        }
      : {}),
  };

  const [bookings, total, fields, aggregates] = await Promise.all([
    db.booking.findMany({
      where,
      include: {
        field: { include: { facility: { select: { name: true, timezone: true } } } },
        payments: { select: { id: true, status: true, method: true, amount: true } },
      },
      orderBy: { startsAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.booking.count({ where }),
    db.field.findMany({
      where: { facility: { ownerId: user.ownerId! } },
      select: { id: true, name: true, facility: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
    db.booking.aggregate({
      where: { field: { facility: { ownerId: user.ownerId! } }, status: { in: ["CONFIRMED", "COMPLETED"] } },
      _sum: { total: true, amountPaid: true, amountDue: true },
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
    return `/owner/bookings?${search.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Opérations"
        title="Réservations"
        description="Toutes les réservations de vos terrains, en ligne et manuelles."
        actions={
          <Button asChild>
            <Link href="/owner/calendar">
              <CalendarDays aria-hidden /> Calendrier
            </Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">Réservations confirmées</p>
            <p className="mt-1 text-2xl font-extrabold text-navy-900">{aggregates._count._all}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">Montant réservé</p>
            <p className="mt-1 text-2xl font-extrabold text-navy-900">{formatCents(Math.round(Number(aggregates._sum.total ?? 0) * 100))}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">Reste à encaisser</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-600">{formatCents(Math.round(Number(aggregates._sum.amountDue ?? 0) * 100))}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="pt-5">
          <form action="/owner/bookings" method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div className="lg:col-span-2">
              <label htmlFor="q" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">Recherche</label>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-400" aria-hidden />
                <Input id="q" name="q" defaultValue={q ?? ""} placeholder="Référence, nom, e-mail…" className="h-10 ps-9" />
              </div>
            </div>
            <div>
              <label htmlFor="status" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">Statut</label>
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
              <label htmlFor="date" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">Date</label>
              <Input id="date" name="date" type="date" defaultValue={date ?? ""} className="h-10" />
            </div>
            <div className="flex gap-2">
              <Select name="field" defaultValue={fieldId ?? ""} className="h-10" aria-label="Terrain">
                <option value="">Tous les terrains</option>
                {fields.map((field) => (
                  <option key={field.id} value={field.id}>
                    {field.name}
                  </option>
                ))}
              </Select>
              <Button type="submit" size="sm" className="h-10 shrink-0">
                <Filter aria-hidden /> Filtrer
              </Button>
            </div>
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
                description="Ajustez les filtres ou créez une réservation manuelle depuis le calendrier."
                action={
                  <Button asChild variant="outline">
                    <Link href="/owner/calendar">Ouvrir le calendrier</Link>
                  </Button>
                }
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
                  <TH className="text-end">Reste</TH>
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
                        <p className="text-[10px] text-navy-400">{booking.source === "MANUAL" ? "Manuelle" : "En ligne"}</p>
                      </TD>
                      <TD>
                        <p className="text-xs font-semibold text-navy-800">{formatInstant(booking.startsAt, timezone, "fr", "EEE d MMM yyyy")}</p>
                        <p className="text-[10px] text-navy-400">
                          {formatInstantTime(booking.startsAt, timezone)}–{formatInstantTime(booking.endsAt, timezone)}
                        </p>
                      </TD>
                      <TD>
                        <p className="text-xs font-semibold text-navy-800">{booking.field.name}</p>
                        <p className="text-[10px] text-navy-400">{booking.field.facility.name}</p>
                      </TD>
                      <TD>
                        <p className="text-xs font-semibold text-navy-800">{booking.customerName}</p>
                        <p className="text-[10px] text-navy-400">{booking.customerPhone}</p>
                      </TD>
                      <TD>
                        <StatusBadge status={booking.status} />
                      </TD>
                      <TD className="text-end text-xs font-bold text-navy-900">
                        {formatCents(Math.round(Number(booking.total) * 100), booking.currency)}
                      </TD>
                      <TD className="text-end text-xs">
                        <span className={Number(booking.amountDue) > 0 ? "font-bold text-amber-600" : "text-navy-400"}>
                          {formatCents(Math.round(Number(booking.amountDue) * 100), booking.currency)}
                        </span>
                      </TD>
                      <TD>
                        <div className="flex items-center justify-end gap-1">
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/owner/payments?booking=${booking.id}`}>Encaisser</Link>
                          </Button>
                          {["PENDING", "CONFIRMED"].includes(booking.status) ? (
                            <details className="relative">
                              <summary className="inline-flex h-9 cursor-pointer list-none items-center rounded-full px-3 text-xs font-semibold text-red-600 hover:bg-red-50">
                                Annuler
                              </summary>
                              <form
                                action={cancelBookingAction}
                                className="absolute end-0 z-20 mt-1 w-64 space-y-2 rounded-2xl border border-navy-100 bg-white p-3 shadow-[var(--shadow-lift)]"
                              >
                                <input type="hidden" name="bookingId" value={booking.id} />
                                <input type="hidden" name="returnTo" value="/owner/bookings" />
                                <p className="text-xs font-semibold text-navy-700">Annuler {booking.reference} ?</p>
                                <p className="text-[10px] text-navy-400">Un remboursement sera initié si un paiement a été encaissé.</p>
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

      <p className="flex items-center gap-1.5 text-[11px] text-navy-400">
        <Download className="size-3.5" aria-hidden /> Les exports détaillés sont disponibles dans Rapports.
      </p>
    </div>
  );
}
