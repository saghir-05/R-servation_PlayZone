import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Building2, Info } from "lucide-react";
import { createFacilityWithFieldAction, createFieldAction } from "@/actions/owner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/guards";
import { SURFACE_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Nouveau terrain" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const SURFACES = ["ARTIFICIAL_GRASS", "NATURAL_GRASS", "FUTSAL_COURT", "PADEL_COURT", "HARD_COURT", "CLAY", "INDOOR"] as const;

export default async function NewFieldPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireOwner("/owner/fields/new"), searchParams]);
  const error = single(params.error);
  const success = single(params.success);
  const facilityId = single(params.facility);

  const [sports, facility] = await Promise.all([
    db.sport.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    facilityId
      ? db.facility.findFirst({ where: { id: facilityId, ownerId: user.ownerId! } })
      : null,
  ]);

  const addToExisting = Boolean(facility);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/owner/fields" className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-500 hover:text-navy-900">
        <ArrowLeft className="size-3.5" aria-hidden /> Retour aux terrains
      </Link>

      <PageHeader
        eyebrow={addToExisting ? facility!.name : "Nouvel établissement"}
        title={addToExisting ? "Ajouter un terrain" : "Créer un établissement et son premier terrain"}
        description={
          addToExisting
            ? "Le terrain sera rattaché à cet établissement. Vous pourrez ajuster ses tarifs et ses horaires ensuite."
            : "Renseignez les informations principales. Vous pourrez compléter les photos, les tarifs et les disponibilités après la création."
        }
        actions={
          <Button asChild variant="outline">
            <Link href="/owner/fields">Annuler</Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      {user.ownerStatus !== "VERIFIED" ? (
        <Alert tone="info" title="Publication après vérification">
          Votre compte gérant est en attente de validation. Les terrains créés resteront en brouillon et ne seront
          pas visibles par les joueurs jusqu&apos;à la validation de votre dossier.
        </Alert>
      ) : null}

      {addToExisting ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="size-4 text-pitch-700" aria-hidden /> {facility!.name}
            </CardTitle>
            <p className="text-xs text-navy-400">
              {facility!.address}, {facility!.city} · {facility!.currency} · {facility!.timezone}
            </p>
          </CardHeader>
          <CardContent>
            <form action={createFieldAction} className="space-y-5">
              <input type="hidden" name="facilityId" value={facility!.id} />
              <input type="hidden" name="status" value={user.ownerStatus === "VERIFIED" ? "PUBLISHED" : "DRAFT"} />
              <FieldGrid sports={sports} />
              <div className="flex items-center gap-3 border-t border-navy-100 pt-4">
                <SubmitButton pendingLabel="Création…">Ajouter le terrain</SubmitButton>
                <Button asChild variant="ghost" type="button">
                  <Link href="/owner/fields">Annuler</Link>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <form action={createFacilityWithFieldAction} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>1. Votre établissement</CardTitle>
              <p className="text-xs text-navy-400">Les informations affichées sur la fiche publique.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nom de l'établissement" htmlFor="name">
                  <Input id="name" name="name" required placeholder="Complexe Atlas Sports" />
                </Field>
                <Field label="Ville" htmlFor="city">
                  <Input id="city" name="city" required placeholder="Casablanca" list="city-suggestions" />
                  <datalist id="city-suggestions">
                    <option value="Casablanca" />
                    <option value="Rabat" />
                    <option value="Fès" />
                    <option value="Marrakech" />
                    <option value="Tanger" />
                    <option value="Agadir" />
                  </datalist>
                </Field>
              </div>
              <Field label="Adresse complète" htmlFor="address">
                <Input id="address" name="address" required placeholder="12, Bd Mohammed V, Quartier Gauthier" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Région" htmlFor="region">
                  <Input id="region" name="region" placeholder="Casablanca-Settat" />
                </Field>
                <Field label="Code postal" htmlFor="postalCode">
                  <Input id="postalCode" name="postalCode" placeholder="20250" />
                </Field>
                <Field label="Fuseau horaire" htmlFor="timezone">
                  <Select id="timezone" name="timezone" defaultValue="Africa/Casablanca">
                    <option value="Africa/Casablanca">Africa/Casablanca</option>
                    <option value="Africa/El_Aaiun">Africa/El_Aaiun</option>
                    <option value="Europe/Paris">Europe/Paris</option>
                  </Select>
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Téléphone" htmlFor="phone">
                  <Input id="phone" name="phone" type="tel" placeholder="+212 5 22 00 00 00" />
                </Field>
                <Field label="E-mail public" htmlFor="email">
                  <Input id="email" name="email" type="email" placeholder="contact@exemple.ma" />
                </Field>
                <Field label="Site web" htmlFor="website">
                  <Input id="website" name="website" type="url" placeholder="https://…" />
                </Field>
              </div>
              <Field label="Description" htmlFor="description">
                <Textarea id="description" name="description" rows={3} placeholder="Présentez votre complexe, ses équipements et son ambiance." />
              </Field>
              <Field label="Photo de couverture (URL)" htmlFor="coverImage" hint="Facultatif. Une image paysage de préférence.">
                <Input id="coverImage" name="coverImage" type="url" placeholder="https://images.unsplash.com/…" />
              </Field>
              <Field label="Règlement intérieur" htmlFor="rules">
                <Textarea id="rules" name="rules" rows={2} placeholder="Chaussures obligatoires, respect des lieux, annulation…" />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Premier terrain</CardTitle>
              <p className="text-xs text-navy-400">Vous pourrez en ajouter d&apos;autres par la suite.</p>
            </CardHeader>
            <CardContent>
              <FieldGrid sports={sports} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Conditions de réservation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Annulation gratuite (heures)" htmlFor="cancellationHours">
                  <Input id="cancellationHours" name="cancellationHours" type="number" min={0} max={720} defaultValue={24} />
                </Field>
                <Field label="Délai minimum (minutes)" htmlFor="minAdvanceMinutes">
                  <Input id="minAdvanceMinutes" name="minAdvanceMinutes" type="number" min={0} max={10080} defaultValue={60} />
                </Field>
                <Field label="Réservation jusqu'à (jours)" htmlFor="maxAdvanceDays">
                  <Input id="maxAdvanceDays" name="maxAdvanceDays" type="number" min={1} max={365} defaultValue={60} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Acompte en ligne (%)" htmlFor="depositPercent" hint="0 = paiement intégral, 100 = acompte total.">
                  <Input id="depositPercent" name="depositPercent" type="number" min={0} max={100} defaultValue={0} />
                </Field>
                <div className="space-y-2.5 rounded-xl border border-navy-100 bg-navy-50/40 p-3.5">
                  <label className="flex items-center gap-2 text-sm text-navy-700">
                    <Checkbox name="allowPayAtVenue" defaultChecked /> Autoriser le paiement sur place
                  </label>
                  <label className="flex items-center gap-2 text-sm text-navy-700">
                    <Checkbox name="requireDepositOnline" /> Exiger l&apos;acompte en ligne
                  </label>
                </div>
              </div>
              <p className="flex items-start gap-2 text-[11px] leading-relaxed text-navy-400">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                Les paiements en ligne sont simulés dans cet environnement de démonstration. Aucun argent réel
                n&apos;est débité.
              </p>
            </CardContent>
          </Card>

          <div className="flex items-center gap-3">
            <SubmitButton pendingLabel="Création…">Créer l&apos;établissement et le terrain</SubmitButton>
            <Button asChild variant="ghost" type="button">
              <Link href="/owner/fields">Annuler</Link>
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function FieldGrid({ sports }: { sports: Array<{ id: string; name: string }> }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom du terrain" htmlFor="fieldName">
          <Input id="fieldName" name="fieldName" required placeholder="Terrain synthétique A" />
        </Field>
        <Field label="Sport" htmlFor="sportId">
          <Select id="sportId" name="sportId" required defaultValue={sports[0]?.id}>
            {sports.map((sport) => (
              <option key={sport.id} value={sport.id}>
                {sport.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Surface" htmlFor="surface">
          <Select id="surface" name="surface" defaultValue="ARTIFICIAL_GRASS">
            {SURFACES.map((value) => (
              <option key={value} value={value}>
                {SURFACE_LABELS[value]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Capacité (joueurs)" htmlFor="capacity">
          <Input id="capacity" name="capacity" type="number" min={2} max={60} defaultValue={10} />
        </Field>
        <Field label="Créneau (minutes)" htmlFor="slotMinutes">
          <Input id="slotMinutes" name="slotMinutes" type="number" min={15} max={240} step={15} defaultValue={60} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Durée minimale (minutes)" htmlFor="minDurationMinutes">
          <Input id="minDurationMinutes" name="minDurationMinutes" type="number" min={15} max={480} step={15} defaultValue={60} />
        </Field>
        <Field label="Durée maximale (minutes)" htmlFor="maxDurationMinutes">
          <Input id="maxDurationMinutes" name="maxDurationMinutes" type="number" min={15} max={480} step={15} defaultValue={180} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Tarif standard / h (MAD)" htmlFor="basePrice">
          <Input id="basePrice" name="basePrice" type="number" min={0} max={100000} step="0.01" required defaultValue={200} />
        </Field>
        <Field label="Tarif heures de pointe / h" htmlFor="peakPrice" hint="18h–23h, facultatif.">
          <Input id="peakPrice" name="peakPrice" type="number" min={0} max={100000} step="0.01" placeholder="280" />
        </Field>
        <Field label="Tarif week-end / h" htmlFor="weekendPrice" hint="Samedi et dimanche, facultatif.">
          <Input id="weekendPrice" name="weekendPrice" type="number" min={0} max={100000} step="0.01" placeholder="320" />
        </Field>
      </div>

      <label className="flex items-center gap-2 text-sm text-navy-700">
        <Checkbox name="indoor" /> Terrain couvert / indoor
      </label>
    </div>
  );
}
