import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  Building2,
  CalendarCheck,
  CalendarPlus,
  Clock3,
  MapPin,
  Percent,
  TrendingUp,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui/feedback";
import { db } from "@/lib/db";
import { formatInstant, formatInstantTime, localDateKey } from "@/lib/dates";
import { requireOwner } from "@/lib/guards";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Tableau de bord gérant" };

export default async function OwnerDashboardPage() {
  const user = await requireOwner();
  const ownerId = user.ownerId!;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [facilities, fieldCount, upcoming, monthStats, commission, recent, newCustomers] = await Promise.all([
    db.facility.findMany({
      where: { ownerId },
      select: { id: true, name: true, city: true, status: true, isDemo: true },
      orderBy: { createdAt: "desc" },
    }),
    db.field.count({ where: { facility: { ownerId } } }),
    db.booking.findMany({
      where: {
        field: { facility: { ownerId } },
        startsAt: { gte: now },
        status: { in: ["PENDING", "CONFIRMED"] },
      },
      include: {
        field: { include: { facility: { select: { name: true, timezone: true } } } },
      },
      orderBy: { startsAt: "asc" },
      take: 5,
    }),
    db.booking.aggregate({
      where: {
        field: { facility: { ownerId } },
        createdAt: { gte: monthStart },
        status: { in: ["CONFIRMED", "COMPLETED"] },
      },
      _count: { _all: true },
      _sum: { total: true, amountPaid: true },
    }),
    db.commission.aggregate({
      where: { ownerId, status: { in: ["PENDING", "INVOICED"] } },
      _sum: { amount: true },
    }),
    db.booking.findMany({
      where: { field: { facility: { ownerId } } },
      include: {
        field: { include: { facility: { select: { timezone: true } } } },
        customer: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    db.booking.groupBy({
      by: ["customerId"],
      where: { field: { facility: { ownerId } }, createdAt: { gte: monthStart } },
    }),
  ]);

  const revenueCents = toCents(monthStats._sum.amountPaid);
  const bookedCents = toCents(monthStats._sum.total);
  const commissionCents = toCents(commission._sum.amount);
  const today = localDateKey(now, "Africa/Casablanca");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Vue d'ensemble"
        title={`Bonjour ${user.name.split(" ")[0]} 👋`}
        description={`${facilities.length} établissement${facilities.length > 1 ? "s" : ""} · ${fieldCount} terrain${fieldCount > 1 ? "s" : ""} · ${new Intl.DateTimeFormat("fr-MA", { dateStyle: "full" }).format(now)}`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/owner/calendar">
                <Clock3 aria-hidden /> Calendrier
              </Link>
            </Button>
            <Button asChild>
              <Link href="/owner/fields/new">
                <CalendarPlus aria-hidden /> Ajouter un terrain
              </Link>
            </Button>
          </>
        }
      />

      {facilities.length === 0 ? (
        <EmptyState
          icon={<Building2 className="size-8" aria-hidden />}
          title="Créez votre premier établissement"
          description="Ajoutez un établissement et un terrain pour commencer à recevoir des réservations."
          action={
            <Button asChild>
              <Link href="/owner/fields/new">Créer un établissement</Link>
            </Button>
          }
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Revenus encaissés (mois)"
          value={formatCents(revenueCents)}
          hint={`sur ${formatCents(bookedCents)} réservés`}
          icon={<Banknote className="size-4" aria-hidden />}
          trend={{ value: `${monthStats._count._all} réservations`, positive: true }}
        />
        <StatCard
          label="Réservations du mois"
          value={monthStats._count._all}
          hint={`${newCustomers.length} client${newCustomers.length > 1 ? "s" : ""} unique${newCustomers.length > 1 ? "s" : ""}`}
          icon={<CalendarCheck className="size-4" aria-hidden />}
        />
        <StatCard
          label="Commissions à régler"
          value={formatCents(commissionCents)}
          hint="PlayZone · en attente de facturation"
          icon={<Percent className="size-4" aria-hidden />}
        />
        <StatCard
          label="À venir"
          value={upcoming.length}
          hint="prochains créneaux confirmés ou en attente"
          icon={<TrendingUp className="size-4" aria-hidden />}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Prochains créneaux</CardTitle>
              <p className="text-xs text-navy-400">Les 5 prochaines réservations de vos terrains.</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/owner/bookings">
                Tout voir <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {upcoming.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-navy-400">Aucun créneau à venir pour le moment.</p>
            ) : (
              <ul className="divide-y divide-navy-100">
                {upcoming.map((booking) => {
                  const timezone = booking.field.facility.timezone;
                  return (
                    <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-navy-900">{booking.customerName}</p>
                        <p className="truncate text-xs text-navy-500">
                          {booking.field.name} · {booking.field.facility.name}
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="text-xs font-semibold text-navy-800">
                          {formatInstant(booking.startsAt, timezone, "fr", "EEE d MMM")} ·{" "}
                          {formatInstantTime(booking.startsAt, timezone)}–{formatInstantTime(booking.endsAt, timezone)}
                        </p>
                        <div className="mt-1 flex items-center justify-end gap-2">
                          <StatusBadge status={booking.status} />
                          <span className="text-[11px] font-bold text-navy-700">
                            {formatCents(Math.round(Number(booking.total) * 100), booking.currency)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Mes établissements</CardTitle>
            <p className="text-xs text-navy-400">Statut de publication et accès rapides.</p>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {facilities.length === 0 ? (
              <p className="text-sm text-navy-400">Aucun établissement enregistré.</p>
            ) : (
              facilities.map((facility) => (
                <div key={facility.id} className="flex items-center justify-between gap-3 rounded-xl border border-navy-100 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy-900">{facility.name}</p>
                    <p className="flex items-center gap-1 text-[11px] text-navy-400">
                      <MapPin className="size-3" aria-hidden /> {facility.city}
                      {facility.isDemo ? " · démonstration" : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge status={facility.status} type="facility" />
                    <Link href={`/owner/fields?facility=${facility.id}`} className="text-navy-300 hover:text-pitch-700" aria-label={`Gérer ${facility.name}`}>
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </div>
                </div>
              ))
            )}
            <Button asChild variant="outline" className="w-full" size="sm">
              <Link href="/owner/fields/new">+ Nouvel établissement</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Dernières réservations</CardTitle>
            <p className="text-xs text-navy-400">Créées récemment, toutes sources confondues.</p>
          </div>
          <Badge variant="outline">{today}</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {recent.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-navy-400">Aucune réservation pour le moment.</p>
          ) : (
            <ul className="divide-y divide-navy-100">
              {recent.map((booking) => (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy-100 text-navy-600">
                      <Users className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-800">{booking.customer.name}</p>
                      <p className="truncate text-[11px] text-navy-400">
                        {booking.reference} · {booking.source === "MANUAL" ? "Manuelle" : "En ligne"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={booking.status} />
                    <span className="text-xs font-bold text-navy-700">
                      {formatCents(Math.round(Number(booking.total) * 100), booking.currency)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
