import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  CalendarCheck,
  Download,
  ReceiptText,
  ScrollText,
  Search,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form-controls";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { formatInstant } from "@/lib/dates";
import { requireAdmin } from "@/lib/guards";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Rapports & audit" };

const PAGE_SIZE = 20;

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function pageHref(params: Record<string, string | undefined>, page: number): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value && key !== "page") query.set(key, value);
  }
  if (page > 1) query.set("page", String(page));
  const qs = query.toString();
  return qs ? `/admin/reports?${qs}` : "/admin/reports";
}

export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("/admin/reports");
  const params = await searchParams;

  const q = (single(params.q) ?? "").trim().slice(0, 120);
  const entity = single(params.entity) ?? "";
  const actor = single(params.actor) ?? "";
  const rawPage = Number(single(params.page) ?? "1");
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
  const skip = (page - 1) * PAGE_SIZE;

  const where = {
    ...(q
      ? {
          OR: [
            { action: { contains: q, mode: "insensitive" as const } },
            { entityId: { contains: q, mode: "insensitive" as const } },
            { actorEmail: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
    ...(entity ? { entityType: entity } : {}),
    ...(actor ? { actorEmail: actor } : {}),
  };

  const [
    logs,
    logCount,
    entityTypes,
    actors,
    userCount,
    customerCount,
    ownerCount,
    bookingCount,
    gmvAgg,
    paidAgg,
    commissionAgg,
    refundAgg,
    auditCount,
  ] = await Promise.all([
    db.auditLog.findMany({
      where,
      include: { actor: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      skip,
      take: PAGE_SIZE,
    }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ["entityType"], select: { entityType: true }, orderBy: { entityType: "asc" } }),
    db.auditLog.findMany({
      distinct: ["actorEmail"],
      where: { actorEmail: { not: null } },
      select: { actorEmail: true },
      orderBy: { actorEmail: "asc" },
      take: 100,
    }),
    db.user.count(),
    db.user.count({ where: { role: "CUSTOMER" } }),
    db.ownerProfile.count(),
    db.booking.count(),
    db.booking.aggregate({
      where: { status: { in: ["CONFIRMED", "COMPLETED"] } },
      _sum: { total: true },
    }),
    db.payment.aggregate({
      where: { status: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] } },
      _sum: { amount: true, amountRefunded: true },
    }),
    db.commission.aggregate({ _sum: { amount: true }, where: { status: "PAID" } }),
    db.refund.aggregate({
      where: { status: { in: ["REQUESTED", "APPROVED", "PROCESSED"] } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    db.auditLog.count(),
  ]);

  const totalPages = Math.max(1, Math.ceil(logCount / PAGE_SIZE));
  const currentParams = { q: q || undefined, entity: entity || undefined, actor: actor || undefined };
  const exportSuffix = new URLSearchParams(
    Object.entries(currentParams).filter((entry): entry is [string, string] => Boolean(entry[1])),
  ).toString();

  const netCollected = Math.max(0, toCents(paidAgg._sum.amount) - toCents(paidAgg._sum.amountRefunded));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pilotage"
        title="Rapports & journal d'audit"
        description="Indicateurs consolidés de la place de marché et traçabilité de toutes les actions d'administration."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/api/admin/reports/export?type=bookings">
                <Download aria-hidden /> Réservations CSV
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/api/admin/reports/export?type=payments">
                <Download aria-hidden /> Paiements CSV
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/api/admin/reports/export?type=audit${exportSuffix ? `&${exportSuffix}` : ""}`}>
                <Download aria-hidden /> Journal CSV
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Volume d'affaires"
          value={formatCents(toCents(gmvAgg._sum.total))}
          hint={`${bookingCount} réservation(s) au total`}
          icon={<Wallet className="size-4" aria-hidden />}
        />
        <StatCard
          label="Encaissements nets"
          value={formatCents(netCollected)}
          hint={`${formatCents(toCents(paidAgg._sum.amountRefunded))} remboursés`}
          icon={<Banknote className="size-4" aria-hidden />}
        />
        <StatCard
          label="Commissions réglées"
          value={formatCents(toCents(commissionAgg._sum.amount))}
          hint="statut « payée »"
          icon={<ShieldCheck className="size-4" aria-hidden />}
        />
        <StatCard
          label="Remboursements"
          value={formatCents(toCents(refundAgg._sum.amount))}
          hint={`${refundAgg._count._all} demande(s)`}
          icon={<ReceiptText className="size-4" aria-hidden />}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr] xl:items-start">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ScrollText className="size-4 text-pitch-700" aria-hidden /> Journal d&apos;audit
              </CardTitle>
              <p className="text-xs text-navy-400">
                {logCount.toLocaleString("fr-FR")} entrée(s) sur {auditCount.toLocaleString("fr-FR")} au total.
              </p>
            </div>
            <Badge variant="outline">Page {page} / {totalPages}</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto]" method="get">
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-300" aria-hidden />
                <Input
                  name="q"
                  defaultValue={q}
                  placeholder="Action, identifiant, e-mail…"
                  className="ps-9"
                  aria-label="Rechercher dans le journal"
                />
              </div>
              <Select name="entity" defaultValue={entity} aria-label="Type d'entité">
                <option value="">Toutes les entités</option>
                {entityTypes.map((row) => (
                  <option key={row.entityType} value={row.entityType}>
                    {row.entityType}
                  </option>
                ))}
              </Select>
              <Select name="actor" defaultValue={actor} aria-label="Auteur">
                <option value="">Tous les auteurs</option>
                {actors.map((row) =>
                  row.actorEmail ? (
                    <option key={row.actorEmail} value={row.actorEmail}>
                      {row.actorEmail}
                    </option>
                  ) : null,
                )}
              </Select>
              <Button type="submit" variant="outline">
                Filtrer
              </Button>
            </form>

            {logs.length === 0 ? (
              <EmptyState
                icon={<ScrollText className="size-8" aria-hidden />}
                title="Aucune entrée"
                description="Aucune action ne correspond à ces filtres."
                action={
                  q || entity || actor ? (
                    <Button asChild variant="outline" size="sm">
                      <Link href="/admin/reports">Réinitialiser les filtres</Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-hidden rounded-xl border border-navy-100">
                <Table>
                  <THead>
                    <tr>
                      <TH>Action</TH>
                      <TH>Entité</TH>
                      <TH>Auteur</TH>
                      <TH className="text-end">Date</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {logs.map((log) => (
                      <TR key={log.id}>
                        <TD>
                          <p className="text-xs font-semibold text-navy-900">{log.action}</p>
                          {log.metadata ? (
                            <p className="mt-0.5 max-w-[22rem] truncate font-mono text-[10px] text-navy-400">
                              {JSON.stringify(log.metadata)}
                            </p>
                          ) : null}
                        </TD>
                        <TD>
                          <p className="text-[11px] font-medium text-navy-700">{log.entityType}</p>
                          {log.entityId ? (
                            <p className="font-mono text-[10px] text-navy-400">{log.entityId.slice(0, 12)}</p>
                          ) : null}
                        </TD>
                        <TD>
                          <p className="text-[11px] text-navy-700">{log.actor?.name ?? "Système"}</p>
                          <p className="text-[10px] text-navy-400">{log.actorEmail ?? log.actor?.email ?? "—"}</p>
                        </TD>
                        <TD className="text-end text-[10px] text-navy-400">
                          {formatInstant(log.createdAt, "Africa/Casablanca", "fr", "d MMM yyyy HH:mm")}
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            )}

            {totalPages > 1 ? (
              <div className="flex items-center justify-between gap-2">
                <Button asChild variant="outline" size="sm" disabled={page <= 1}>
                  <Link href={pageHref(currentParams, Math.max(1, page - 1))} aria-disabled={page <= 1}>
                    <ArrowLeft aria-hidden /> Précédent
                  </Link>
                </Button>
                <span className="text-[11px] text-navy-400">
                  {skip + 1}–{Math.min(skip + PAGE_SIZE, logCount)} sur {logCount}
                </span>
                <Button asChild variant="outline" size="sm" disabled={page >= totalPages}>
                  <Link href={pageHref(currentParams, Math.min(totalPages, page + 1))} aria-disabled={page >= totalPages}>
                    Suivant <ArrowRight aria-hidden />
                  </Link>
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="size-4 text-pitch-700" aria-hidden /> Communauté
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {[
                { label: "Comptes", value: userCount },
                { label: "Clients", value: customerCount },
                { label: "Gérants", value: ownerCount },
                { label: "Réservations", value: bookingCount },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between rounded-xl border border-navy-100 px-3 py-2">
                  <span className="text-xs text-navy-600">{row.label}</span>
                  <span className="text-sm font-bold text-navy-900">{row.value.toLocaleString("fr-FR")}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarCheck className="size-4 text-pitch-700" aria-hidden /> Exports disponibles
              </CardTitle>
              <p className="text-xs text-navy-400">Fichiers CSV encodés UTF-8 (séparateur point-virgule).</p>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                { type: "bookings", label: "Réservations (toutes)" },
                { type: "payments", label: "Paiements & remboursements" },
                { type: "customers", label: "Clients & activité" },
                { type: "owners", label: "Gérants & commissions" },
                { type: "audit", label: "Journal d'audit filtré" },
              ].map((row) => (
                <Link
                  key={row.type}
                  href={`/api/admin/reports/export?type=${row.type}${row.type === "audit" && exportSuffix ? `&${exportSuffix}` : ""}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2 text-xs font-semibold text-navy-700 transition hover:border-pitch-300 hover:text-pitch-700"
                >
                  {row.label}
                  <Download className="size-3.5" aria-hidden />
                </Link>
              ))}
            </CardContent>
          </Card>

          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
            Les exportations contiennent des données personnelles. Utilisez-les conformément à la réglementation sur la
            protection des données.
          </p>
        </div>
      </div>
    </div>
  );
}
