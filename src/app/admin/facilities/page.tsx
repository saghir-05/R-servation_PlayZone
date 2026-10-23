import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Filter, MapPin, Search, Star, StarOff } from "lucide-react";
import { moderateFacilityAction, toggleFacilityFeaturedAction } from "@/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";

export const metadata: Metadata = { title: "Établissements" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const FACILITY_STATUSES = ["DRAFT", "PENDING_REVIEW", "PUBLISHED", "PAUSED", "SUSPENDED"] as const;

export default async function AdminFacilitiesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("/admin/facilities");
  const params = await searchParams;
  const error = single(params.error);
  const success = single(params.success);
  const q = single(params.q)?.trim();
  const status = single(params.status);
  const city = single(params.city);
  const page = Math.max(1, Number(single(params.page)) || 1);
  const pageSize = 20;

  const where = {
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { address: { contains: q, mode: "insensitive" as const } },
            { owner: { businessName: { contains: q, mode: "insensitive" as const } } },
          ],
        }
      : {}),
    ...(status && FACILITY_STATUSES.includes(status as (typeof FACILITY_STATUSES)[number])
      ? { status: status as (typeof FACILITY_STATUSES)[number] }
      : {}),
    ...(city ? { city } : {}),
  };

  const [facilities, total, publishedCount, pendingCount, cities] = await Promise.all([
    db.facility.findMany({
      where,
      include: {
        owner: { select: { businessName: true, status: true, user: { select: { name: true, email: true } } } },
        fields: {
          select: {
            id: true,
            name: true,
            status: true,
            _count: { select: { bookings: true } },
          },
        },
      },
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.facility.count({ where }),
    db.facility.count({ where: { status: "PUBLISHED" } }),
    db.facility.count({ where: { status: "PENDING_REVIEW" } }),
    db.city.findMany({ orderBy: { name: "asc" }, select: { name: true } }),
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
    return `/admin/facilities?${search.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Catalogue"
        title="Établissements"
        description="Publiez, mettez en pause ou suspendez les établissements et leurs terrains."
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Établissements" value={total} hint="selon les filtres" icon={<Building2 className="size-4" aria-hidden />} />
        <StatCard label="Publiés" value={publishedCount} hint="visibles sur le site" />
        <StatCard label="En validation" value={pendingCount} hint="en attente de modération" />
      </div>

      <Card>
        <CardContent className="pt-5">
          <form action="/admin/facilities" method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div className="lg:col-span-2">
              <label htmlFor="q" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Recherche
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-400" aria-hidden />
                <Input id="q" name="q" defaultValue={q ?? ""} placeholder="Nom, adresse, gérant…" className="h-10 ps-9" />
              </div>
            </div>
            <div>
              <label htmlFor="status" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Statut
              </label>
              <Select id="status" name="status" defaultValue={status ?? ""} className="h-10">
                <option value="">Tous</option>
                {FACILITY_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="city" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Ville
              </label>
              <Select id="city" name="city" defaultValue={city ?? ""} className="h-10">
                <option value="">Toutes</option>
                {cities.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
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

      {facilities.length === 0 ? (
        <EmptyState
          icon={<Building2 className="size-8" aria-hidden />}
          title="Aucun établissement trouvé"
          description="Ajustez les filtres pour élargir la recherche."
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {facilities.map((facility) => {
            const bookingCount = facility.fields.reduce((total, field) => total + field._count.bookings, 0);
            return (
              <Card key={facility.id} className={facility.isFeatured ? "border-pitch-300" : undefined}>
                <CardContent className="space-y-3 pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-navy-900">
                        {facility.name}
                        <StatusBadge status={facility.status} type="facility" />
                        {facility.isDemo ? <Badge variant="amber">Démo</Badge> : null}
                        {facility.isFeatured ? <Badge variant="green">À la une</Badge> : null}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-navy-400">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" aria-hidden /> {facility.address}, {facility.city}
                        </span>
                        <span>{facility.fields.length} terrain(s)</span>
                        <span>{bookingCount} réservation(s)</span>
                      </p>
                    </div>
                    <div className="text-end text-[10px] text-navy-400">
                      <p className="font-semibold text-navy-600">{facility.owner.businessName}</p>
                      <p>{facility.owner.user.email}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {facility.fields.map((field) => (
                      <span
                        key={field.id}
                        className="rounded-full border border-navy-100 bg-navy-50 px-2 py-0.5 text-[10px] text-navy-500"
                        title={`${field._count.bookings} réservations`}
                      >
                        {field.name} · {field.status.toLowerCase()}
                      </span>
                    ))}
                    {facility.fields.length === 0 ? <span className="text-[11px] text-navy-400">Aucun terrain.</span> : null}
                  </div>

                  <div className="flex flex-wrap items-end justify-between gap-3 border-t border-navy-100 pt-3">
                    <form action={moderateFacilityAction} className="flex items-end gap-2">
                      <input type="hidden" name="facilityId" value={facility.id} />
                      <div>
                        <label
                          htmlFor={`status-${facility.id}`}
                          className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400"
                        >
                          Statut
                        </label>
                        <Select id={`status-${facility.id}`} name="status" defaultValue={facility.status} className="h-9 w-40 text-xs">
                          {FACILITY_STATUSES.map((value) => (
                            <option key={value} value={value}>
                              {value}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <SubmitButton size="sm" variant="outline" className="h-9" pendingLabel="…">
                        Appliquer
                      </SubmitButton>
                    </form>

                    <div className="flex items-center gap-2">
                      <form action={toggleFacilityFeaturedAction}>
                        <input type="hidden" name="facilityId" value={facility.id} />
                        <SubmitButton size="sm" variant="ghost" className="h-9" pendingLabel="…">
                          {facility.isFeatured ? (
                            <>
                              <StarOff aria-hidden /> Retirer
                            </>
                          ) : (
                            <>
                              <Star aria-hidden /> Mettre à la une
                            </>
                          )}
                        </SubmitButton>
                      </form>
                      {facility.status === "PUBLISHED" ? (
                        <Button asChild variant="ghost" size="sm" className="h-9">
                          <Link href={`/fields/${facility.slug}`} target="_blank">
                            Voir
                          </Link>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-navy-400">
          {total} établissement{total > 1 ? "s" : ""} · page {page} / {pages}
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
    </div>
  );
}
