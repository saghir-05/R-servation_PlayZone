import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock3, ImagePlus, MapPin, Trash2, Users } from "lucide-react";
import {
  addFieldImageAction,
  deleteFieldImageAction,
  updateFieldAction,
} from "@/actions/owner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, PageHeader, StatusBadge } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { formatCents, toCents } from "@/lib/money";
import { SURFACE_LABELS } from "@/lib/labels";
import { requireOwner } from "@/lib/guards";

export const metadata: Metadata = { title: "Modifier un terrain" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const SURFACES = ["ARTIFICIAL_GRASS", "NATURAL_GRASS", "FUTSAL_COURT", "PADEL_COURT", "HARD_COURT", "CLAY", "INDOOR"] as const;

export default async function OwnerFieldDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [user, { id }, query] = await Promise.all([requireOwner("/owner/fields"), params, searchParams]);
  const error = single(query.error);
  const success = single(query.success);

  const field = await db.field.findFirst({
    where: { id, facility: { ownerId: user.ownerId! } },
    include: {
      sport: true,
      facility: true,
      images: { orderBy: { sortOrder: "asc" } },
      pricingRules: { orderBy: [{ priority: "desc" }, { startMinute: "asc" }] },
      _count: { select: { bookings: true } },
    },
  });

  if (!field) notFound();

  const sports = await db.sport.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  const minPrice = field.pricingRules.length
    ? Math.min(...field.pricingRules.map((rule) => toCents(rule.pricePerHour as never)))
    : null;

  return (
    <div className="space-y-6">
      <Link href="/owner/fields" className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-500 hover:text-navy-900">
        <ArrowLeft className="size-3.5" aria-hidden /> Retour aux terrains
      </Link>

      <PageHeader
        eyebrow={`${field.facility.name} · ${field.facility.city}`}
        title={field.name}
        description={`${SURFACE_LABELS[field.surface] ?? field.surface} · ${field.capacity} joueurs · ${field._count.bookings} réservations · tarif dès ${minPrice !== null ? formatCents(minPrice, field.facility.currency) : "—"}`}
        actions={
          <>
            <StatusBadge status={field.status} type="field" />
            <Button asChild variant="outline">
              <Link href={`/owner/calendar?field=${field.id}`}>
                <Clock3 aria-hidden /> Planning
              </Link>
            </Button>
            <Button asChild>
              <Link href={`/owner/pricing?field=${field.id}`}>Gérer les tarifs</Link>
            </Button>
          </>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px] xl:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Informations du terrain</CardTitle>
            <p className="text-xs text-navy-400">
              Les modifications sont immédiatement visibles sur la fiche publique lorsque le terrain est publié.
            </p>
          </CardHeader>
          <CardContent>
            <form action={updateFieldAction} className="space-y-4">
              <input type="hidden" name="fieldId" value={field.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nom du terrain" htmlFor="name">
                  <Input id="name" name="name" defaultValue={field.name} required />
                </Field>
                <Field label="Sport" htmlFor="sportId">
                  <Select id="sportId" name="sportId" defaultValue={field.sportId}>
                    {sports.map((sport) => (
                      <option key={sport.id} value={sport.id}>
                        {sport.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <Field label="Description" htmlFor="description">
                <Textarea id="description" name="description" rows={3} defaultValue={field.description ?? ""} />
              </Field>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Surface" htmlFor="surface">
                  <Select id="surface" name="surface" defaultValue={field.surface}>
                    {SURFACES.map((value) => (
                      <option key={value} value={value}>
                        {SURFACE_LABELS[value]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Capacité" htmlFor="capacity">
                  <Input id="capacity" name="capacity" type="number" min={2} max={60} defaultValue={field.capacity} />
                </Field>
                <Field label="Créneau (min)" htmlFor="slotMinutes">
                  <Input id="slotMinutes" name="slotMinutes" type="number" min={15} max={240} step={15} defaultValue={field.slotMinutes} />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Durée minimale (min)" htmlFor="minDurationMinutes">
                  <Input id="minDurationMinutes" name="minDurationMinutes" type="number" min={15} max={480} step={15} defaultValue={field.minDurationMinutes} />
                </Field>
                <Field label="Durée maximale (min)" htmlFor="maxDurationMinutes">
                  <Input id="maxDurationMinutes" name="maxDurationMinutes" type="number" min={15} max={480} step={15} defaultValue={field.maxDurationMinutes} />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Statut" htmlFor="status">
                  <Select id="status" name="status" defaultValue={field.status}>
                    <option value="DRAFT">Brouillon</option>
                    <option value="PUBLISHED">Publié</option>
                    <option value="PAUSED">En pause</option>
                    <option value="MAINTENANCE">Maintenance</option>
                  </Select>
                </Field>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-sm text-navy-700">
                    <Checkbox name="indoor" defaultChecked={field.indoor} /> Terrain couvert / indoor
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-3 border-t border-navy-100 pt-4">
                <SubmitButton pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
                <Button asChild variant="ghost" type="button">
                  <Link href="/owner/fields">Annuler</Link>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Photos</CardTitle>
              <p className="text-xs text-navy-400">{field.images.length} photo{field.images.length > 1 ? "s" : ""}</p>
            </CardHeader>
            <CardContent className="space-y-3">
              {field.images.length === 0 ? (
                <p className="text-sm text-navy-400">Aucune photo. La couverture de l&apos;établissement sera utilisée.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {field.images.map((image) => (
                    <div key={image.id} className="group relative overflow-hidden rounded-xl border border-navy-100">
                      <div className="relative aspect-[4/3] bg-navy-100">
                        <Image src={image.url} alt={image.alt ?? field.name} fill sizes="160px" className="object-cover" />
                      </div>
                      {image.isCover ? (
                        <Badge variant="green" className="absolute start-1.5 top-1.5">
                          Couverture
                        </Badge>
                      ) : null}
                      <form action={deleteFieldImageAction} className="absolute end-1.5 top-1.5">
                        <input type="hidden" name="fieldId" value={field.id} />
                        <input type="hidden" name="imageId" value={image.id} />
                        <SubmitButton
                          size="icon"
                          variant="danger"
                          className="size-7 rounded-full opacity-90"
                          aria-label="Supprimer la photo"
                          pendingLabel=""
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </SubmitButton>
                      </form>
                    </div>
                  ))}
                </div>
              )}

              <form action={addFieldImageAction} className="space-y-2 border-t border-navy-100 pt-3">
                <input type="hidden" name="fieldId" value={field.id} />
                <Field label="Ajouter une photo (URL)" htmlFor="url">
                  <Input id="url" name="url" type="url" required placeholder="https://images.unsplash.com/…" />
                </Field>
                <Field label="Texte alternatif" htmlFor="alt">
                  <Input id="alt" name="alt" placeholder="Terrain synthétique au coucher du soleil" />
                </Field>
                <SubmitButton variant="outline" size="sm" className="w-full" pendingLabel="Ajout…">
                  <ImagePlus aria-hidden /> Ajouter la photo
                </SubmitButton>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Aperçu public</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-navy-600">
              <p className="flex items-center gap-2">
                <MapPin className="size-4 text-pitch-600" aria-hidden /> {field.facility.address}
              </p>
              <p className="flex items-center gap-2">
                <Users className="size-4 text-pitch-600" aria-hidden /> {field.capacity} joueurs · {field.slotMinutes} min
              </p>
              {field.status === "PUBLISHED" ? (
                <Button asChild variant="outline" size="sm" className="mt-2 w-full">
                  <Link href={`/fields/${field.slug}`} target="_blank">
                    Voir la fiche publique
                  </Link>
                </Button>
              ) : (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Le terrain n&apos;est pas publié : la fiche publique n&apos;est pas accessible.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
