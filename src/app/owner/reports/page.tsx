import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, CalendarCheck, Download, Percent, TrendingUp, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui/feedback";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import {
  formatMonthLabel,
  localDateKey,
  monthKeyOf,
  shiftDateKey,
  zonedMinutesToUtc,
} from "@/lib/dates";
import { requireOwner } from "@/lib/guards";
import { formatCents, percentOf, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Rapports" };

const RANGE_MONTHS = 6;

export default async function OwnerReportsPage() {
  const user = await requireOwner("/owner/reports");
  const now = new Date();
  const todayKey = localDateKey(now, "Africa/Casablanca");
  const rangeStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (RANGE_MONTHS - 1), 1));
  const rangeEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  const upcomingStart = zonedMinutesToUtc(todayKey, 0);
  const upcomingEnd = zonedMinutesToUtc(shiftDateKey(todayKey, 30), 0);

  const [bookings, commissions, fields, upcomingBookings, statusGroups, reviews] = await Promise.all([
    db.booking.findMany({
      where: {
        field: { facility: { ownerId: user.ownerId! } },
        startsAt: { gte: rangeStart, lt: rangeEnd },
      },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        status: true,
        total: true,
        amountPaid: true,
        currency: true,
        fieldId: true,
        field: { select: { name: true, facility: { select: { name: true, timezone: true, currency: true } } } },
      },
    }),
    db.commission.aggregate({
      where: { ownerId: user.ownerId! },
      _sum: { amount: true },
    }),
    db.field.findMany({
      where: { facility: { ownerId: user.ownerId! } },
      select: {
        id: true,
        name: true,
        status: true,
        facility: {
          select: {
            name: true,
            openingHours: { orderBy: { dayOfWeek: "asc" } },
          },
        },
      },
    }),
    db.booking.findMany({
      where: {
        field: { facility: { ownerId: user.ownerId! } },
        startsAt: { gte: upcomingStart, lt: upcomingEnd },
        status: { in: ["PENDING", "CONFIRMED", "COMPLETED"] },
      },
      select: { fieldId: true, startsAt: true, endsAt: true, durationMinutes: true },
    }),
    db.booking.groupBy({
      by: ["status"],
      where: { field: { facility: { ownerId: user.ownerId! } }, startsAt: { gte: rangeStart, lt: rangeEnd } },
      _count: { _all: true },
      _sum: { total: true },
    }),
    db.review.aggregate({
      where: { field: { facility: { ownerId: user.ownerId! } }, isPublished: true },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);

  const months = Array.from({ length: RANGE_MONTHS }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (RANGE_MONTHS - 1 - index), 15));
    return monthKeyOf(date);
  });

  const monthly = months.map((monthKey) => {
    const rows = bookings.filter((booking) => monthKeyOf(booking.startsAt, "Africa/Casablanca") === monthKey);
    const confirmed = rows.filter((booking) => ["CONFIRMED", "COMPLETED"].includes(booking.status));
    return {
      monthKey,
      label: formatMonthLabel(monthKey),
      count: rows.length,
      bookedCents: confirmed.reduce((total, booking) => total + toCents(booking.total), 0),
      paidCents: confirmed.reduce((total, booking) => total + toCents(booking.amountPaid), 0),
    };
  });

  const maxBooked = Math.max(1, ...monthly.map((month) => month.bookedCents));

  const perField = new Map<
    string,
    { name: string; facility: string; count: number; bookedCents: number; paidCents: number }
  >();
  for (const booking of bookings) {
    const key = booking.fieldId;
    const current =
      perField.get(key) ?? {
        name: booking.field.name,
        facility: booking.field.facility.name,
        count: 0,
        bookedCents: 0,
        paidCents: 0,
      };
    current.count += 1;
    if (["CONFIRMED", "COMPLETED"].includes(booking.status)) {
      current.bookedCents += toCents(booking.total);
      current.paidCents += toCents(booking.amountPaid);
    }
    perField.set(key, current);
  }
  const fieldRows = [...perField.values()].sort((a, b) => b.bookedCents - a.bookedCents);

  const monthlyCount = monthly.reduce((total, month) => total + month.count, 0);
  const bookedCents = monthly.reduce((total, month) => total + month.bookedCents, 0);
  const paidCents = monthly.reduce((total, month) => total + month.paidCents, 0);

  // Capacity estimate: published fields × their facility's weekly opening hours.
  const publishedFields = fields.filter((field) => field.status === "PUBLISHED");
  let capacityMinutes = 0;
  for (let offset = 0; offset < 30; offset += 1) {
    const dateKey = shiftDateKey(todayKey, offset);
    const weekday = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
    for (const field of publishedFields) {
      const hours = field.facility.openingHours.find((row) => row.dayOfWeek === weekday);
      if (hours && !hours.isClosed) capacityMinutes += Math.max(0, hours.closesMinute - hours.opensMinute);
    }
  }
  const bookedUpcomingMinutes = upcomingBookings.reduce((total, booking) => total + booking.durationMinutes, 0);
  const occupancy = capacityMinutes > 0 ? Math.min(100, Math.round((bookedUpcomingMinutes / capacityMinutes) * 100)) : 0;

  const commissionCents = toCents(commissions._sum.amount);
  const commissionPaid = percentOf(paidCents, 5);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analyse"
        title="Rapports"
        description={`Performance de vos terrains sur les ${RANGE_MONTHS} derniers mois et les 30 prochains jours.`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/api/owner/reports/export?type=bookings">
                <Download aria-hidden /> Réservations CSV
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/api/owner/reports/export?type=payments">
                <Download aria-hidden /> Paiements CSV
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Réservations (6 mois)"
          value={monthlyCount}
          hint="toutes sources"
          icon={<CalendarCheck className="size-4" aria-hidden />}
        />
        <StatCard
          label="Volume réservé"
          value={formatCents(bookedCents)}
          hint={`${formatCents(paidCents)} encaissés`}
          icon={<Wallet className="size-4" aria-hidden />}
        />
        <StatCard
          label="Taux d'occupation"
          value={`${occupancy} %`}
          hint="30 prochains jours"
          icon={<TrendingUp className="size-4" aria-hidden />}
        />
        <StatCard
          label="Commissions PlayZone"
          value={formatCents(commissionCents)}
          hint={`≈ ${formatCents(commissionPaid)} sur les 6 mois`}
          icon={<Percent className="size-4" aria-hidden />}
        />
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="size-4 text-pitch-700" aria-hidden /> Volume réservé par mois
            </CardTitle>
            <p className="text-xs text-navy-400">Réservations confirmées et terminées, en montant total.</p>
          </div>
          <Badge variant="outline">MAD</Badge>
        </CardHeader>
        <CardContent>
          <div className="flex h-52 items-end gap-3 sm:gap-5">
            {monthly.map((month) => {
              const height = Math.max(4, Math.round((month.bookedCents / maxBooked) * 100));
              return (
                <div key={month.monthKey} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="text-[10px] font-bold text-navy-700">
                    {month.bookedCents > 0 ? formatCents(month.bookedCents) : "—"}
                  </span>
                  <div
                    className="w-full max-w-16 rounded-t-lg bg-gradient-to-t from-pitch-600 to-pitch-400"
                    style={{ height: `${height}%` }}
                    title={`${month.label} : ${formatCents(month.bookedCents)}`}
                  />
                  <span className="text-[10px] capitalize text-navy-400">{month.label.split(" ")[0]}</span>
                  <span className="text-[10px] text-navy-400">{month.count} rés.</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr] xl:items-start">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Performance par terrain</CardTitle>
            <p className="text-xs text-navy-400">Classement sur les {RANGE_MONTHS} derniers mois.</p>
          </CardHeader>
          <CardContent className="p-0">
            {fieldRows.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={<BarChart3 className="size-8" aria-hidden />}
                  title="Pas encore de données"
                  description="Les statistiques apparaîtront après vos premières réservations."
                />
              </div>
            ) : (
              <Table>
                <THead>
                  <tr>
                    <TH>Terrain</TH>
                    <TH className="text-end">Rés.</TH>
                    <TH className="text-end">Réservé</TH>
                    <TH className="text-end">Encaissé</TH>
                    <TH>Part du volume</TH>
                  </tr>
                </THead>
                <TBody>
                  {fieldRows.map((row) => (
                    <TR key={`${row.facility}-${row.name}`}>
                      <TD>
                        <p className="text-xs font-semibold text-navy-900">{row.name}</p>
                        <p className="text-[10px] text-navy-400">{row.facility}</p>
                      </TD>
                      <TD className="text-end text-xs">{row.count}</TD>
                      <TD className="text-end text-xs font-bold text-navy-900">{formatCents(row.bookedCents)}</TD>
                      <TD className="text-end text-xs text-pitch-700">{formatCents(row.paidCents)}</TD>
                      <TD>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-navy-100">
                            <div
                              className="h-full rounded-full bg-pitch-500"
                              style={{ width: `${bookedCents > 0 ? Math.round((row.bookedCents / bookedCents) * 100) : 0}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-navy-400">
                            {bookedCents > 0 ? Math.round((row.bookedCents / bookedCents) * 100) : 0} %
                          </span>
                        </div>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Répartition par statut</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {statusGroups.length === 0 ? (
                <p className="text-sm text-navy-400">Aucune réservation sur la période.</p>
              ) : (
                statusGroups
                  .sort((a, b) => b._count._all - a._count._all)
                  .map((group) => (
                    <div key={group.status} className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                      <StatusBadge status={group.status} />
                      <div className="text-end">
                        <p className="text-xs font-bold text-navy-800">{group._count._all}</p>
                        <p className="text-[10px] text-navy-400">{formatCents(toCents(group._sum.total))}</p>
                      </div>
                    </div>
                  ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Satisfaction</CardTitle>
            </CardHeader>
            <CardContent>
              {reviews._count._all === 0 ? (
                <p className="text-sm text-navy-400">Aucun avis publié pour le moment.</p>
              ) : (
                <>
                  <p className="text-3xl font-extrabold text-navy-900">
                    {Number(reviews._avg.rating ?? 0).toFixed(1)}
                    <span className="text-sm font-semibold text-navy-400"> / 5</span>
                  </p>
                  <p className="mt-1 text-xs text-navy-400">
                    {reviews._count._all} avis client{reviews._count._all > 1 ? "s" : ""} publié{reviews._count._all > 1 ? "s" : ""}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
