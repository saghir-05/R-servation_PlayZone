import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Building2, CalendarPlus, Clock3, MapPin, Pencil, Plus, Users } from "lucide-react";
import { toggleFieldStatusAction } from "@/actions/owner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatusBadge } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/guards";
import { formatCents, toCents } from "@/lib/money";
import { SURFACE_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Mes terrains" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OwnerFieldsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireOwner("/owner/fields"), searchParams]);
  const success = single(params.success);
  const error = single(params.error);
  const facilityFilter = single(params.facility);

  const facilities = await db.facility.findMany({
    where: { ownerId: user.ownerId!, ...(facilityFilter ? { id: facilityFilter } : {}) },
    include: {
      fields: {
        include: {
          sport: true,
          images: { orderBy: { sortOrder: "asc" }, take: 1 },
          pricingRules: { where: { isActive: true }, select: { pricePerHour: true } },
          _count: { select: { bookings: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const allFacilities = await db.facility.findMany({
    where: { ownerId: user.ownerId! },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Catalogue"
        title="Mes terrains"
        description="Gérez vos établissements, la publication de vos terrains et leurs informations."
        actions={
          <Button asChild>
            <Link href="/owner/fields/new">
              <Plus aria-hidden /> Nouveau terrain
            </Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      {allFacilities.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          <Link
            href="/owner/fields"
            className={
              !facilityFilter
                ? "rounded-full bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white"
                : "rounded-full border border-navy-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-600"
            }
          >
            Tous les établissements
          </Link>
          {allFacilities.map((facility) => (
            <Link
              key={facility.id}
              href={`/owner/fields?facility=${facility.id}`}
              className={
                facilityFilter === facility.id
                  ? "rounded-full bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white"
                  : "rounded-full border border-navy-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-600"
              }
            >
              {facility.name}
            </Link>
          ))}
        </div>
      ) : null}

      {facilities.length === 0 ? (
        <EmptyState
          icon={<Building2 className="size-8" aria-hidden />}
          title="Aucun établissement"
          description="Créez un établissement et son premier terrain pour commencer à recevoir des réservations."
          action={
            <Button asChild>
              <Link href="/owner/fields/new">Créer un établissement</Link>
            </Button>
          }
        />
      ) : (
        facilities.map((facility) => (
          <Card key={facility.id} className="overflow-hidden">
            <div className="flex flex-col gap-4 border-b border-navy-100 bg-navy-50/50 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-navy-900 text-white">
                  <Building2 className="size-5" aria-hidden />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-navy-900">{facility.name}</h2>
                    <StatusBadge status={facility.status} type="facility" />
                    {facility.isDemo ? <Badge variant="amber">Démonstration</Badge> : null}
                  </div>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-navy-500">
                    <MapPin className="size-3.5" aria-hidden /> {facility.address}, {facility.city}
                  </p>
                  <p className="mt-1 text-[11px] text-navy-400">
                    {facility.depositPercent}% d&apos;acompte · annulation {facility.cancellationHours} h avant ·
                    paiement sur place {facility.allowPayAtVenue ? "autorisé" : "désactivé"}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/owner/settings?facility=${facility.id}`}>
                    <Pencil aria-hidden /> Réglages
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/owner/availability?facility=${facility.id}`}>
                    <Clock3 aria-hidden /> Horaires
                  </Link>
                </Button>
              </div>
            </div>

            {facility.fields.length === 0 ? (
              <div className="p-5">
                <p className="text-sm text-navy-400">Aucun terrain dans cet établissement.</p>
                <Button asChild size="sm" className="mt-3">
                  <Link href={`/owner/fields/new?facility=${facility.id}`}>Ajouter un terrain</Link>
                </Button>
              </div>
            ) : (
              <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
                {facility.fields.map((field) => {
                  const cover = field.images[0]?.url ?? facility.coverImage;
                  const minPrice = field.pricingRules.length
                    ? Math.min(...field.pricingRules.map((rule) => toCents(rule.pricePerHour as never)))
                    : null;
                  const nextStatus =
                    field.status === "PUBLISHED" ? "PAUSED" : field.status === "MAINTENANCE" ? "DRAFT" : "PUBLISHED";

                  return (
                    <div key={field.id} className="overflow-hidden rounded-xl border border-navy-100 bg-white">
                      <div className="relative aspect-[16/9] bg-navy-100">
                        {cover ? (
                          <Image src={cover} alt={field.name} fill sizes="(max-width:768px) 100vw, 33vw" className="object-cover" />
                        ) : (
                          <div className="hero-mesh h-full w-full" />
                        )}
                        <div className="absolute start-3 top-3 flex gap-2">
                          <Badge variant="dark">{field.sport.name}</Badge>
                          <StatusBadge status={field.status} type="field" />
                        </div>
                      </div>
                      <div className="p-4">
                        <h3 className="text-sm font-bold text-navy-900">{field.name}</h3>
                        <p className="mt-0.5 text-[11px] text-navy-400">
                          {SURFACE_LABELS[field.surface] ?? field.surface} · {field.capacity} joueurs ·{" "}
                          {field.slotMinutes} min
                        </p>
                        <div className="mt-2 flex items-center justify-between text-xs">
                          <span className="font-bold text-navy-900">
                            {minPrice !== null ? `${formatCents(minPrice, facility.currency)} / h` : "Aucun tarif"}
                          </span>
                          <span className="inline-flex items-center gap-1 text-navy-400">
                            <Users className="size-3.5" aria-hidden /> {field._count.bookings} rés.
                          </span>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/owner/fields/${field.id}`}>Modifier</Link>
                          </Button>
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/owner/pricing?field=${field.id}`}>Tarifs</Link>
                          </Button>
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/owner/calendar?field=${field.id}`}>
                              <CalendarPlus aria-hidden /> Planning
                            </Link>
                          </Button>
                          <form action={toggleFieldStatusAction}>
                            <input type="hidden" name="fieldId" value={field.id} />
                            <input type="hidden" name="status" value={nextStatus} />
                            <SubmitButton size="sm" variant="soft" pendingLabel="…">
                              {nextStatus === "PUBLISHED" ? "Publier" : "Mettre en pause"}
                            </SubmitButton>
                          </form>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border-t border-navy-100 px-5 py-3">
              <Link
                href={`/owner/calendar?facility=${facility.id}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-pitch-700 hover:underline"
              >
                Voir le planning de l&apos;établissement <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
