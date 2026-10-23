import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Building2, CreditCard, Landmark, Settings, ShieldCheck, UserCog } from "lucide-react";
import { updateFacilityAction, updateOwnerProfileAction } from "@/actions/owner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, PageHeader, StatusBadge } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { formatInstant } from "@/lib/dates";
import { requireOwner } from "@/lib/guards";

export const metadata: Metadata = { title: "Réglages gérant" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OwnerSettingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireOwner("/owner/settings"), searchParams]);
  const error = single(params.error);
  const success = single(params.success);

  const owner = await db.ownerProfile.findUnique({
    where: { id: user.ownerId! },
    include: {
      user: { select: { name: true, email: true, createdAt: true } },
      facilities: {
        include: { _count: { select: { fields: true } } },
        orderBy: { name: "asc" },
      },
    },
  });

  if (!owner) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Compte"
        title="Réglages"
        description="Profil gérant, coordonnées de versement et politiques de réservation de chaque établissement."
        actions={
          <Button asChild variant="outline">
            <Link href="/profile">
              <UserCog aria-hidden /> Mon compte
            </Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-navy-400">
              <ShieldCheck className="size-3.5" aria-hidden /> Vérification
            </p>
            <div className="mt-2">
              <StatusBadge status={owner.status} type="owner" />
            </div>
            <p className="mt-2 text-[11px] text-navy-400">
              {owner.verifiedAt
                ? `Validé le ${formatInstant(owner.verifiedAt, "Africa/Casablanca", "fr", "d MMM yyyy")}`
                : "Dossier en cours d'examen par PlayZone."}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-navy-400">
              <CreditCard className="size-3.5" aria-hidden /> Commission
            </p>
            <p className="mt-1 text-2xl font-extrabold text-navy-900">{Number(owner.commissionRate).toFixed(2)} %</p>
            <p className="text-[11px] text-navy-400">sur les encaissements de vos terrains</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-navy-400">
              <Building2 className="size-3.5" aria-hidden /> Établissements
            </p>
            <p className="mt-1 text-2xl font-extrabold text-navy-900">{owner.facilities.length}</p>
            <p className="text-[11px] text-navy-400">
              {owner.facilities.reduce((total, facility) => total + facility._count.fields, 0)} terrain(s) au total
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profil gérant</CardTitle>
          <p className="text-xs text-navy-400">
            Ces informations sont utilisées sur vos documents et par notre équipe de vérification.
          </p>
        </CardHeader>
        <CardContent>
          <form action={updateOwnerProfileAction} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom commercial" htmlFor="businessName">
                <Input id="businessName" name="businessName" defaultValue={owner.businessName} required minLength={2} />
              </Field>
              <Field label="Raison sociale" htmlFor="legalName">
                <Input id="legalName" name="legalName" defaultValue={owner.legalName ?? ""} placeholder="SARL PlayZone Fès" />
              </Field>
              <Field label="Identifiant fiscal (ICE)" htmlFor="taxId">
                <Input id="taxId" name="taxId" defaultValue={owner.taxId ?? ""} placeholder="001234567000012" />
              </Field>
              <Field label="Téléphone" htmlFor="phone">
                <Input id="phone" name="phone" type="tel" defaultValue={owner.phone ?? ""} placeholder="+212 6 12 34 56 78" />
              </Field>
              <Field label="Ville" htmlFor="city">
                <Input id="city" name="city" defaultValue={owner.city ?? ""} placeholder="Fès" />
              </Field>
              <Field label="Adresse" htmlFor="address">
                <Input id="address" name="address" defaultValue={owner.address ?? ""} placeholder="12 avenue Hassan II" />
              </Field>
            </div>
            <Field label="Présentation" htmlFor="description">
              <Textarea id="description" name="description" rows={3} defaultValue={owner.description ?? ""} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="IBAN de versement"
                htmlFor="payoutIban"
                hint="Utilisé pour les virements de vos recettes nettes. Donnée de démonstration."
              >
                <Input id="payoutIban" name="payoutIban" defaultValue={owner.payoutIban ?? ""} placeholder="MA64 …" />
              </Field>
              <div className="rounded-xl border border-navy-100 bg-navy-50/60 p-3 text-[11px] text-navy-500">
                <p className="flex items-center gap-1.5 font-semibold text-navy-700">
                  <Landmark className="size-3.5" aria-hidden /> Compte de connexion
                </p>
                <p className="mt-1">
                  {owner.user.name} · {owner.user.email}
                </p>
                <Link href="/profile" className="mt-1 inline-block font-semibold text-pitch-700 hover:underline">
                  Modifier mon mot de passe
                </Link>
              </div>
            </div>
            <div className="border-t border-navy-100 pt-4">
              <SubmitButton pendingLabel="Enregistrement…">Enregistrer le profil</SubmitButton>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Settings className="size-4 text-pitch-700" aria-hidden /> Établissements & politiques
            </CardTitle>
            <p className="text-xs text-navy-400">
              Annulation, acompte et paiement sur place. Ces règles s&apos;appliquent aux nouvelles réservations.
            </p>
          </div>
          <Badge variant="outline">{owner.facilities.length} établissement(s)</Badge>
        </CardHeader>
        <CardContent className="space-y-3">
          {owner.facilities.length === 0 ? (
            <p className="text-sm text-navy-400">Aucun établissement. Créez-en un depuis « Terrains ».</p>
          ) : (
            owner.facilities.map((facility) => (
              <details key={facility.id} className="rounded-2xl border border-navy-100">
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <span>
                    <span className="block text-sm font-bold text-navy-900">{facility.name}</span>
                    <span className="block text-[11px] text-navy-400">
                      {facility.city} · {facility._count.fields} terrain(s) · {facility.timezone}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <StatusBadge status={facility.status} type="facility" />
                    <BadgeCheck className="size-4 text-navy-300" aria-hidden />
                  </span>
                </summary>
                <form action={updateFacilityAction} className="space-y-4 border-t border-navy-100 px-4 py-4">
                  <input type="hidden" name="facilityId" value={facility.id} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Nom" htmlFor={`name-${facility.id}`}>
                      <Input id={`name-${facility.id}`} name="name" defaultValue={facility.name} required />
                    </Field>
                    <Field label="Adresse" htmlFor={`address-${facility.id}`}>
                      <Input id={`address-${facility.id}`} name="address" defaultValue={facility.address} required />
                    </Field>
                    <Field label="Ville" htmlFor={`city-${facility.id}`}>
                      <Input id={`city-${facility.id}`} name="city" defaultValue={facility.city} required />
                    </Field>
                    <Field label="Région" htmlFor={`region-${facility.id}`}>
                      <Input id={`region-${facility.id}`} name="region" defaultValue={facility.region ?? ""} />
                    </Field>
                    <Field label="Code postal" htmlFor={`postalCode-${facility.id}`}>
                      <Input id={`postalCode-${facility.id}`} name="postalCode" defaultValue={facility.postalCode ?? ""} />
                    </Field>
                    <Field label="Téléphone" htmlFor={`phone-${facility.id}`}>
                      <Input id={`phone-${facility.id}`} name="phone" type="tel" defaultValue={facility.phone ?? ""} />
                    </Field>
                    <Field label="E-mail" htmlFor={`email-${facility.id}`}>
                      <Input id={`email-${facility.id}`} name="email" type="email" defaultValue={facility.email ?? ""} />
                    </Field>
                    <Field label="Site web" htmlFor={`website-${facility.id}`}>
                      <Input id={`website-${facility.id}`} name="website" type="url" defaultValue={facility.website ?? ""} />
                    </Field>
                    <Field label="Image de couverture (URL)" htmlFor={`coverImage-${facility.id}`} className="sm:col-span-2">
                      <Input id={`coverImage-${facility.id}`} name="coverImage" defaultValue={facility.coverImage ?? ""} />
                    </Field>
                    <Field label="Fuseau horaire" htmlFor={`timezone-${facility.id}`}>
                      <Input id={`timezone-${facility.id}`} name="timezone" defaultValue={facility.timezone} />
                    </Field>
                    <Field label="Description" htmlFor={`description-${facility.id}`} className="sm:col-span-2">
                      <Textarea
                        id={`description-${facility.id}`}
                        name="description"
                        rows={2}
                        defaultValue={facility.description ?? ""}
                      />
                    </Field>
                    <Field label="Règles de l'établissement" htmlFor={`rules-${facility.id}`} className="sm:col-span-2">
                      <Textarea id={`rules-${facility.id}`} name="rules" rows={2} defaultValue={facility.rules ?? ""} />
                    </Field>
                  </div>

                  <div className="grid gap-4 border-t border-navy-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Annulation (heures)" htmlFor={`cancellationHours-${facility.id}`}>
                      <Input
                        id={`cancellationHours-${facility.id}`}
                        name="cancellationHours"
                        type="number"
                        min={0}
                        max={720}
                        defaultValue={facility.cancellationHours}
                      />
                    </Field>
                    <Field label="Délai min. (min)" htmlFor={`minAdvanceMinutes-${facility.id}`}>
                      <Input
                        id={`minAdvanceMinutes-${facility.id}`}
                        name="minAdvanceMinutes"
                        type="number"
                        min={0}
                        max={10080}
                        defaultValue={facility.minAdvanceMinutes}
                      />
                    </Field>
                    <Field label="Réservation max. (jours)" htmlFor={`maxAdvanceDays-${facility.id}`}>
                      <Input
                        id={`maxAdvanceDays-${facility.id}`}
                        name="maxAdvanceDays"
                        type="number"
                        min={0}
                        max={365}
                        defaultValue={facility.maxAdvanceDays}
                      />
                    </Field>
                    <Field label="Acompte (%)" htmlFor={`depositPercent-${facility.id}`}>
                      <Input
                        id={`depositPercent-${facility.id}`}
                        name="depositPercent"
                        type="number"
                        min={0}
                        max={100}
                        defaultValue={facility.depositPercent}
                      />
                    </Field>
                  </div>

                  <div className="flex flex-wrap gap-5">
                    <label className="flex items-center gap-2 text-xs text-navy-700">
                      <Checkbox name="allowPayAtVenue" defaultChecked={facility.allowPayAtVenue} /> Paiement sur place autorisé
                    </label>
                    <label className="flex items-center gap-2 text-xs text-navy-700">
                      <Checkbox name="requireDepositOnline" defaultChecked={facility.requireDepositOnline} /> Acompte en ligne obligatoire
                    </label>
                  </div>

                  <div className="flex items-center gap-2 border-t border-navy-100 pt-3">
                    <SubmitButton size="sm" pendingLabel="Enregistrement…">
                      Enregistrer {facility.name}
                    </SubmitButton>
                    <Select name="currency" defaultValue={facility.currency} disabled className="h-9 w-28" aria-label="Devise">
                      <option value={facility.currency}>{facility.currency}</option>
                    </Select>
                  </div>
                  <p className="text-[10px] text-navy-400">
                    La devise est fixée à {facility.currency} pour cet établissement. Contactez le support PlayZone pour la modifier.
                  </p>
                </form>
              </details>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
