import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  Building2,
  CalendarCheck,
  CircleDollarSign,
  Clock3,
  ShieldAlert,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui/feedback";
import { db } from "@/lib/db";
import { formatInstant } from "@/lib/dates";
import { requireAdmin } from "@/lib/guards";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Administration" };

export default async function AdminDashboardPage() {
  await requireAdmin("/admin");
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    userCount,
    ownerPending,
    facilityCount,
    publishedFields,
    monthBookings,
    monthPayments,
    commissionPending,
    pendingOwners,
    refundQueue,
    recentAudit,
    topFacilities,
    bookingsByStatus,
  ] = await Promise.all([
    db.user.count(),
    db.ownerProfile.count({ where: { status: "PENDING" } }),
    db.facility.count(),
    db.field.count({ where: { status: "PUBLISHED" } }),
    db.booking.aggregate({
      where: { createdAt: { gte: monthStart }, status: { in: ["CONFIRMED", "COMPLETED", "PENDING"] } },
      _count: { _all: true },
      _sum: { total: true },
    }),
    db.payment.aggregate({
      where: {
        paidAt: { gte: monthStart },
        status: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] },
      },
      _sum: { amount: true, amountRefunded: true },
    }),
    db.commission.aggregate({
      where: { status: { in: ["PENDING", "INVOICED"] } },
      _sum: { amount: true },
    }),
    db.ownerProfile.findMany({
      where: { status: "PENDING" },
      include: { user: { select: { name: true, email: true } }, _count: { select: { facilities: true } } },
      orderBy: { createdAt: "asc" },
      take: 5,
    }),
    db.refund.findMany({
      where: { status: { in: ["REQUESTED", "APPROVED", "FAILED"] } },
      include: { booking: { select: { reference: true, customerName: true } } },
      orderBy: { createdAt: "asc" },
      take: 5,
    }),
    db.auditLog.findMany({
      include: { actor: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    db.facility.findMany({
      include: {
        _count: { select: { fields: true } },
        fields: { select: { _count: { select: { bookings: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    db.booking.groupBy({
      by: ["status"],
      where: { createdAt: { gte: monthStart } },
      _count: { _all: true },
    }),
  ]);

  const gmvCents = toCents(monthBookings._sum.total);
  const collectedCents = Math.max(
    0,
    toCents(monthPayments._sum.amount) - toCents(monthPayments._sum.amountRefunded),
  );
  const commissionCents = toCents(commissionPending._sum.amount);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pilotage"
        title="Vue d'ensemble"
        description={`État de la place de marché au ${new Intl.DateTimeFormat("fr-MA", { dateStyle: "long" }).format(now)}.`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/owners">
                <ShieldAlert aria-hidden /> Vérifications ({ownerPending})
              </Link>
            </Button>
            <Button asChild>
              <Link href="/admin/reports">
                <Clock3 aria-hidden /> Journal d&apos;audit
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Volume d'affaires (mois)"
          value={formatCents(gmvCents)}
          hint={`${formatCents(collectedCents)} encaissés`}
          icon={<CircleDollarSign className="size-4" aria-hidden />}
          trend={{ value: `${monthBookings._count._all} réservations`, positive: true }}
        />
        <StatCard
          label="Commissions à recevoir"
          value={formatCents(commissionCents)}
          hint="en attente ou facturées"
          icon={<Banknote className="size-4" aria-hidden />}
        />
        <StatCard
          label="Comptes"
          value={userCount}
          hint={`${ownerPending} gérant(s) à vérifier`}
          icon={<Users className="size-4" aria-hidden />}
        />
        <StatCard
          label="Catalogue"
          value={facilityCount}
          hint={`${publishedFields} terrains publiés`}
          icon={<Building2 className="size-4" aria-hidden />}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Vérifications en attente</CardTitle>
              <p className="text-xs text-navy-400">Dossiers gérants à examiner avant publication.</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/owners">
                Tout voir <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {pendingOwners.length === 0 ? (
              <p className="rounded-xl border border-dashed border-navy-200 px-4 py-6 text-center text-sm text-navy-400">
                Aucun dossier en attente. 🎉
              </p>
            ) : (
              pendingOwners.map((owner) => (
                <div key={owner.id} className="flex items-center justify-between gap-3 rounded-xl border border-navy-100 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy-900">{owner.businessName}</p>
                    <p className="truncate text-[11px] text-navy-400">
                      {owner.user.name} · {owner.user.email} · {owner._count.facilities} établissement(s)
                    </p>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/admin/owners?owner=${owner.id}`}>Examiner</Link>
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Remboursements à traiter</CardTitle>
              <p className="text-xs text-navy-400">Demandes clients et paiements reçus après annulation.</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/refunds">
                Ouvrir <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {refundQueue.length === 0 ? (
              <p className="rounded-xl border border-dashed border-navy-200 px-4 py-6 text-center text-sm text-navy-400">
                Aucun remboursement en attente.
              </p>
            ) : (
              refundQueue.map((refund) => (
                <div key={refund.id} className="flex items-center justify-between gap-3 rounded-xl border border-navy-100 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy-900">
                      {formatCents(toCents(refund.amount), refund.currency)}
                    </p>
                    <p className="truncate text-[11px] text-navy-400">
                      {refund.booking.reference} · {refund.booking.customerName}
                    </p>
                  </div>
                  <StatusBadge status={refund.status} type="refund" />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Activité récente</CardTitle>
              <p className="text-xs text-navy-400">Huit dernières actions journalisées.</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/reports">
                Journal complet <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {recentAudit.length === 0 ? (
              <div className="p-5">
                <EmptyState title="Aucune activité" description="Les actions d'administration apparaîtront ici." />
              </div>
            ) : (
              <ul className="divide-y divide-navy-100">
                {recentAudit.map((log) => (
                  <li key={log.id} className="flex items-start justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-navy-800">{log.action}</p>
                      <p className="truncate text-[10px] text-navy-400">
                        {log.actorEmail ?? log.actor?.email ?? "système"} · {log.entityType}
                        {log.entityId ? ` #${log.entityId.slice(0, 8)}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-navy-400">
                      {formatInstant(log.createdAt, "Africa/Casablanca", "fr", "d MMM HH:mm")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Réservations du mois</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {bookingsByStatus.length === 0 ? (
                <p className="text-sm text-navy-400">Aucune réservation créée ce mois.</p>
              ) : (
                bookingsByStatus
                  .sort((a, b) => b._count._all - a._count._all)
                  .map((row) => (
                    <div key={row.status} className="flex items-center justify-between">
                      <StatusBadge status={row.status} />
                      <span className="text-sm font-bold text-navy-800">{row._count._all}</span>
                    </div>
                  ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Derniers établissements</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {topFacilities.map((facility) => (
                <div key={facility.id} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/admin/facilities?q=${encodeURIComponent(facility.name)}`}
                      className="block truncate text-xs font-semibold text-navy-800 hover:text-pitch-700"
                    >
                      {facility.name}
                    </Link>
                    <p className="text-[10px] text-navy-400">
                      {facility.city} · {facility._count.fields} terrain(s) ·{" "}
                      {facility.fields.reduce((total, field) => total + field._count.bookings, 0)} rés.
                    </p>
                  </div>
                  <StatusBadge status={facility.status} type="facility" />
                </div>
              ))}
              {topFacilities.length === 0 ? <p className="text-sm text-navy-400">Aucun établissement.</p> : null}
            </CardContent>
          </Card>
        </div>
      </div>

      <p className="flex flex-wrap items-center gap-2 text-[11px] text-navy-400">
        <Badge variant="outline">Données de démonstration</Badge>
        <span>
          Les établissements marqués « démonstration » sont fictifs. Les paiements en ligne utilisent le prestataire
          simulé.
        </span>
        <CalendarCheck className="size-3.5" aria-hidden />
      </p>
    </div>
  );
}
