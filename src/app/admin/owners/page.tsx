import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Filter, Mail, MapPin, Search, ShieldCheck } from "lucide-react";
import { reviewOwnerAction, updateOwnerCommissionAction } from "@/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { formatInstant } from "@/lib/dates";
import { requireAdmin } from "@/lib/guards";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Gérants" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const OWNER_STATUSES = ["PENDING", "VERIFIED", "REJECTED", "SUSPENDED"] as const;

export default async function AdminOwnersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("/admin/owners");
  const params = await searchParams;
  const error = single(params.error);
  const success = single(params.success);
  const q = single(params.q)?.trim();
  const status = single(params.status);
  const focusOwner = single(params.owner);

  const where = {
    ...(q
      ? {
          OR: [
            { businessName: { contains: q, mode: "insensitive" as const } },
            { legalName: { contains: q, mode: "insensitive" as const } },
            { city: { contains: q, mode: "insensitive" as const } },
            { user: { name: { contains: q, mode: "insensitive" as const } } },
            { user: { email: { contains: q, mode: "insensitive" as const } } },
          ],
        }
      : {}),
    ...(status && OWNER_STATUSES.includes(status as (typeof OWNER_STATUSES)[number])
      ? { status: status as (typeof OWNER_STATUSES)[number] }
      : {}),
  };

  const [owners, pendingCount, verifiedCount, suspendedCount, commissions] = await Promise.all([
    db.ownerProfile.findMany({
      where,
      include: {
        user: { select: { name: true, email: true, phone: true, createdAt: true, isActive: true } },
        facilities: {
          select: {
            id: true,
            name: true,
            city: true,
            status: true,
            isDemo: true,
            fields: { select: { id: true, name: true, status: true, _count: { select: { bookings: true } } } },
          },
          orderBy: { name: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.ownerProfile.count({ where: { status: "PENDING" } }),
    db.ownerProfile.count({ where: { status: "VERIFIED" } }),
    db.ownerProfile.count({ where: { status: "SUSPENDED" } }),
    db.commission.aggregate({ where: { status: { in: ["PENDING", "INVOICED"] } }, _sum: { amount: true } }),
  ]);

  const sorted = [...owners].sort((a, b) => {
    const rank = (value: string) => (value === "PENDING" ? 0 : value === "SUSPENDED" ? 1 : 2);
    return rank(a.status) - rank(b.status) || a.businessName.localeCompare(b.businessName);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Partenaires"
        title="Gérants"
        description="Vérifiez les dossiers, ajustez les commissions et contrôlez les établissements publiés."
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Dossiers en attente" value={pendingCount} hint="à examiner" icon={<ShieldCheck className="size-4" aria-hidden />} />
        <StatCard label="Gérants vérifiés" value={verifiedCount} hint="publiés sur PlayZone" icon={<Building2 className="size-4" aria-hidden />} />
        <StatCard label="Comptes suspendus" value={suspendedCount} hint="annonces retirées" />
        <StatCard label="Commissions à recevoir" value={formatCents(toCents(commissions._sum.amount))} hint="en attente / facturées" />
      </div>

      <Card>
        <CardContent className="pt-5">
          <form action="/admin/owners" method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div className="lg:col-span-3">
              <label htmlFor="q" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Recherche
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-400" aria-hidden />
                <Input id="q" name="q" defaultValue={q ?? ""} placeholder="Établissement, gérant, ville…" className="h-10 ps-9" />
              </div>
            </div>
            <div>
              <label htmlFor="status" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Statut
              </label>
              <Select id="status" name="status" defaultValue={status ?? ""} className="h-10">
                <option value="">Tous</option>
                {OWNER_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" size="sm" className="h-10">
              <Filter aria-hidden /> Filtrer
            </Button>
          </form>
        </CardContent>
      </Card>

      {sorted.length === 0 ? (
        <EmptyState
          icon={<Building2 className="size-8" aria-hidden />}
          title="Aucun gérant trouvé"
          description="Les nouveaux dossiers apparaissent ici dès leur inscription."
        />
      ) : (
        <div className="space-y-4">
          {sorted.map((owner) => {
            const bookingCount = owner.facilities.reduce(
              (total, facility) =>
                total + facility.fields.reduce((fieldTotal, field) => fieldTotal + field._count.bookings, 0),
              0,
            );
            const focused = focusOwner === owner.id;
            return (
              <Card key={owner.id} className={focused ? "border-2 border-pitch-300" : undefined}>
                <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                      {owner.businessName}
                      <StatusBadge status={owner.status} type="owner" />
                      {owner.user.isActive ? null : <Badge variant="red">Compte désactivé</Badge>}
                    </CardTitle>
                    <p className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-navy-400">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="size-3" aria-hidden /> {owner.user.email}
                      </span>
                      {owner.city ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" aria-hidden /> {owner.city}
                        </span>
                      ) : null}
                      <span>
                        Inscrit le {formatInstant(owner.user.createdAt, "Africa/Casablanca", "fr", "d MMM yyyy")}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-navy-500">
                    <Badge variant="outline">{owner.facilities.length} établissement(s)</Badge>
                    <Badge variant="outline">{bookingCount} réservation(s)</Badge>
                    <Badge variant="outline">Commission {Number(owner.commissionRate).toFixed(2)} %</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 text-xs text-navy-600 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">Raison sociale</p>
                      <p>{owner.legalName ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">ICE</p>
                      <p>{owner.taxId ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">Téléphone</p>
                      <p>{owner.phone ?? owner.user.phone ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">Versements</p>
                      <p className="truncate">{owner.payoutIban ?? "Non renseigné"}</p>
                    </div>
                  </div>

                  {owner.description ? <p className="text-xs leading-relaxed text-navy-500">{owner.description}</p> : null}

                  {owner.rejectionNote && owner.status === "REJECTED" ? (
                    <Alert tone="error" title="Motif du refus">
                      {owner.rejectionNote}
                    </Alert>
                  ) : null}

                  {owner.facilities.length > 0 ? (
                    <div className="rounded-xl border border-navy-100">
                      <p className="border-b border-navy-100 px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-navy-400">
                        Établissements
                      </p>
                      <ul className="divide-y divide-navy-100">
                        {owner.facilities.map((facility) => (
                          <li key={facility.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-navy-800">
                                {facility.name}
                                {facility.isDemo ? <span className="ms-1 text-[9px] text-amber-600">démo</span> : null}
                              </p>
                              <p className="text-[10px] text-navy-400">
                                {facility.city} · {facility.fields.length} terrain(s) ·{" "}
                                {facility.fields.reduce((total, field) => total + field._count.bookings, 0)} rés.
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge status={facility.status} type="facility" />
                              <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-[10px]">
                                <Link href={`/admin/facilities?q=${encodeURIComponent(facility.name)}`}>Modérer</Link>
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="rounded-xl bg-navy-50 px-3 py-2 text-xs text-navy-400">Aucun établissement créé.</p>
                  )}

                  <div className="grid gap-4 border-t border-navy-100 pt-4 lg:grid-cols-2">
                    <form action={reviewOwnerAction} className="space-y-2">
                      <input type="hidden" name="ownerId" value={owner.id} />
                      <Field label="Décision de vérification" htmlFor={`note-${owner.id}`}>
                        <Textarea
                          id={`note-${owner.id}`}
                          name="note"
                          rows={2}
                          placeholder="Note de refus ou de suspension (optionnel)…"
                        />
                      </Field>
                      <div className="flex flex-wrap gap-2">
                        <SubmitButton name="decision" value="VERIFIED" size="sm" pendingLabel="Validation…">
                          Vérifier & publier
                        </SubmitButton>
                        <SubmitButton name="decision" value="REJECTED" size="sm" variant="outline" pendingLabel="Refus…">
                          Refuser
                        </SubmitButton>
                        <SubmitButton name="decision" value="SUSPENDED" size="sm" variant="danger" pendingLabel="Suspension…">
                          Suspendre
                        </SubmitButton>
                      </div>
                      <p className="text-[10px] text-navy-400">
                        Vérifier publie les établissements en attente. Suspendre retire les annonces publiées.
                      </p>
                    </form>

                    <form action={updateOwnerCommissionAction} className="flex flex-wrap items-end gap-2 lg:justify-end">
                      <input type="hidden" name="ownerId" value={owner.id} />
                      <Field label="Taux de commission (%)" htmlFor={`rate-${owner.id}`} className="max-w-32">
                        <Input
                          id={`rate-${owner.id}`}
                          name="rate"
                          type="number"
                          min={0}
                          max={50}
                          step="0.25"
                          defaultValue={Number(owner.commissionRate)}
                          className="h-9"
                        />
                      </Field>
                      <SubmitButton size="sm" variant="outline" className="h-9" pendingLabel="…">
                        Mettre à jour
                      </SubmitButton>
                    </form>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
