import type { Metadata } from "next";
import Link from "next/link";
import { Pencil, Plus, Tag, TicketPercent, Trash2 } from "lucide-react";
import { deleteCouponAction, saveCouponAction, toggleCouponAction } from "@/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/guards";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Promotions" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function dateInput(date: Date | null): string {
  return date ? date.toISOString().slice(0, 10) : "";
}

export default async function AdminPromotionsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("/admin/promotions");
  const params = await searchParams;
  const error = single(params.error);
  const success = single(params.success);

  const [coupons, owners, activeCount, redemptionsAgg, discountsAgg] = await Promise.all([
    db.coupon.findMany({
      include: {
        owner: { select: { businessName: true } },
        field: { select: { name: true } },
        _count: { select: { redemptions: true } },
      },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    }),
    db.ownerProfile.findMany({
      where: { status: "VERIFIED" },
      select: { id: true, businessName: true },
      orderBy: { businessName: "asc" },
    }),
    db.coupon.count({ where: { isActive: true } }),
    db.couponRedemption.count(),
    db.booking.aggregate({
      where: { couponId: { not: null }, status: { in: ["CONFIRMED", "COMPLETED"] } },
      _sum: { discount: true },
    }),
  ]);

  const now = new Date();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Croissance"
        title="Promotions"
        description="Codes de réduction, limites d'utilisation et portée (globale, gérant ou terrain)."
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Codes actifs" value={activeCount} hint={`${coupons.length} au total`} icon={<Tag className="size-4" aria-hidden />} />
        <StatCard label="Utilisations" value={redemptionsAgg} hint="réservations avec code" icon={<TicketPercent className="size-4" aria-hidden />} />
        <StatCard label="Remises accordées" value={formatCents(toCents(discountsAgg._sum.discount))} hint="réservations confirmées" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="size-4 text-pitch-700" aria-hidden /> Nouveau code promotionnel
          </CardTitle>
          <p className="text-xs text-navy-400">
            Les codes sont sensibles à la casse à la saisie mais normalisés en majuscules. Laissez la portée vide pour un
            code global.
          </p>
        </CardHeader>
        <CardContent>
          <form action={saveCouponAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Code" htmlFor="new-code">
              <Input id="new-code" name="code" placeholder="SUMMER20" required pattern="[A-Za-z0-9_-]{3,30}" />
            </Field>
            <Field label="Type" htmlFor="new-type">
              <Select id="new-type" name="type" defaultValue="PERCENT">
                <option value="PERCENT">Pourcentage</option>
                <option value="FIXED">Montant fixe (MAD)</option>
              </Select>
            </Field>
            <Field label="Valeur" htmlFor="new-value">
              <Input id="new-value" name="value" type="number" min="0.01" step="0.01" required />
            </Field>
            <Field label="Limite / client" htmlFor="new-perCustomerLimit">
              <Input id="new-perCustomerLimit" name="perCustomerLimit" type="number" min="1" max="100" defaultValue={1} />
            </Field>
            <Field label="Montant minimum" htmlFor="new-minAmount">
              <Input id="new-minAmount" name="minAmount" type="number" min="0" step="0.01" placeholder="0" />
            </Field>
            <Field label="Remise maximale" htmlFor="new-maxDiscount">
              <Input id="new-maxDiscount" name="maxDiscount" type="number" min="0" step="0.01" placeholder="Illimitée" />
            </Field>
            <Field label="Utilisations max." htmlFor="new-maxRedemptions">
              <Input id="new-maxRedemptions" name="maxRedemptions" type="number" min="1" placeholder="Illimitées" />
            </Field>
            <Field label="Gérant (optionnel)" htmlFor="new-ownerId">
              <Select id="new-ownerId" name="ownerId" defaultValue="">
                <option value="">Tous</option>
                {owners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.businessName}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Début" htmlFor="new-startsAt">
              <Input id="new-startsAt" name="startsAt" type="date" />
            </Field>
            <Field label="Fin" htmlFor="new-endsAt">
              <Input id="new-endsAt" name="endsAt" type="date" />
            </Field>
            <Field label="Description" htmlFor="new-description" className="sm:col-span-2">
              <Input id="new-description" name="description" placeholder="−20 % sur les réservations d'été" />
            </Field>
            <label className="flex items-center gap-2 text-xs text-navy-700 lg:col-span-2">
              <Checkbox name="isActive" defaultChecked /> Activer immédiatement
            </label>
            <div className="lg:col-span-4">
              <SubmitButton pendingLabel="Création…">
                <Plus aria-hidden /> Créer le code
              </SubmitButton>
            </div>
          </form>
        </CardContent>
      </Card>

      {coupons.length === 0 ? (
        <EmptyState
          icon={<Tag className="size-8" aria-hidden />}
          title="Aucun code promotionnel"
          description="Créez votre premier code pour stimuler les réservations."
        />
      ) : (
        <div className="space-y-3">
          {coupons.map((coupon) => {
            const expired = coupon.endsAt ? coupon.endsAt < now : false;
            const exhausted = coupon.maxRedemptions !== null && coupon.redemptionCount >= coupon.maxRedemptions;
            return (
              <Card key={coupon.id}>
                <CardContent className="space-y-3 pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-navy-900">
                        <span className="font-mono tracking-wide">{coupon.code}</span>
                        <Badge variant={coupon.isActive ? "green" : "neutral"}>{coupon.isActive ? "Actif" : "Inactif"}</Badge>
                        <Badge variant="outline">
                          {coupon.type === "PERCENT"
                            ? `−${Number(coupon.value).toFixed(0)} %`
                            : `−${formatCents(toCents(coupon.value), coupon.currency)}`}
                        </Badge>
                        {expired ? <Badge variant="red">Expiré</Badge> : null}
                        {exhausted ? <Badge variant="amber">Épuisé</Badge> : null}
                      </p>
                      <p className="mt-1 text-[11px] text-navy-400">
                        {coupon.description ?? "Sans description"}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-3 text-[10px] text-navy-400">
                        <span>Portée : {coupon.field?.name ?? coupon.owner?.businessName ?? "toute la plateforme"}</span>
                        <span>Min. {coupon.minAmount ? formatCents(toCents(coupon.minAmount), coupon.currency) : "—"}</span>
                        <span>
                          Plafond {coupon.maxDiscount ? formatCents(toCents(coupon.maxDiscount), coupon.currency) : "—"}
                        </span>
                        <span>
                          {coupon.redemptionCount} / {coupon.maxRedemptions ?? "∞"} utilisation(s)
                        </span>
                        <span>{coupon.perCustomerLimit} / client</span>
                        {coupon.startsAt ? <span>du {dateInput(coupon.startsAt)}</span> : null}
                        {coupon.endsAt ? <span>au {dateInput(coupon.endsAt)}</span> : null}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <form action={toggleCouponAction}>
                        <input type="hidden" name="couponId" value={coupon.id} />
                        <SubmitButton size="sm" variant="outline" className="h-8" pendingLabel="…">
                          {coupon.isActive ? "Désactiver" : "Activer"}
                        </SubmitButton>
                      </form>
                      <form action={deleteCouponAction}>
                        <input type="hidden" name="couponId" value={coupon.id} />
                        <SubmitButton
                          size="icon"
                          variant="ghost"
                          className="size-8 text-red-600 hover:bg-red-50"
                          aria-label={`Supprimer ${coupon.code}`}
                          pendingLabel=""
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </SubmitButton>
                      </form>
                    </div>
                  </div>

                  <details className="rounded-xl border border-navy-100">
                    <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-[11px] font-semibold text-navy-600">
                      <Pencil className="size-3.5" aria-hidden /> Modifier {coupon.code}
                    </summary>
                    <form action={saveCouponAction} className="grid gap-3 border-t border-navy-100 p-3 sm:grid-cols-2 lg:grid-cols-4">
                      <input type="hidden" name="couponId" value={coupon.id} />
                      <Field label="Code" htmlFor={`code-${coupon.id}`}>
                        <Input id={`code-${coupon.id}`} name="code" defaultValue={coupon.code} required />
                      </Field>
                      <Field label="Type" htmlFor={`type-${coupon.id}`}>
                        <Select id={`type-${coupon.id}`} name="type" defaultValue={coupon.type}>
                          <option value="PERCENT">Pourcentage</option>
                          <option value="FIXED">Montant fixe</option>
                        </Select>
                      </Field>
                      <Field label="Valeur" htmlFor={`value-${coupon.id}`}>
                        <Input id={`value-${coupon.id}`} name="value" type="number" min="0.01" step="0.01" defaultValue={Number(coupon.value)} required />
                      </Field>
                      <Field label="Limite / client" htmlFor={`limit-${coupon.id}`}>
                        <Input
                          id={`limit-${coupon.id}`}
                          name="perCustomerLimit"
                          type="number"
                          min="1"
                          max="100"
                          defaultValue={coupon.perCustomerLimit}
                        />
                      </Field>
                      <Field label="Montant minimum" htmlFor={`min-${coupon.id}`}>
                        <Input
                          id={`min-${coupon.id}`}
                          name="minAmount"
                          type="number"
                          min="0"
                          step="0.01"
                          defaultValue={coupon.minAmount ? Number(coupon.minAmount) : ""}
                        />
                      </Field>
                      <Field label="Remise maximale" htmlFor={`max-${coupon.id}`}>
                        <Input
                          id={`max-${coupon.id}`}
                          name="maxDiscount"
                          type="number"
                          min="0"
                          step="0.01"
                          defaultValue={coupon.maxDiscount ? Number(coupon.maxDiscount) : ""}
                        />
                      </Field>
                      <Field label="Utilisations max." htmlFor={`redemptions-${coupon.id}`}>
                        <Input
                          id={`redemptions-${coupon.id}`}
                          name="maxRedemptions"
                          type="number"
                          min="1"
                          defaultValue={coupon.maxRedemptions ?? ""}
                        />
                      </Field>
                      <Field label="Gérant" htmlFor={`owner-${coupon.id}`}>
                        <Select id={`owner-${coupon.id}`} name="ownerId" defaultValue={coupon.ownerId ?? ""}>
                          <option value="">Tous</option>
                          {owners.map((owner) => (
                            <option key={owner.id} value={owner.id}>
                              {owner.businessName}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Début" htmlFor={`starts-${coupon.id}`}>
                        <Input id={`starts-${coupon.id}`} name="startsAt" type="date" defaultValue={dateInput(coupon.startsAt)} />
                      </Field>
                      <Field label="Fin" htmlFor={`ends-${coupon.id}`}>
                        <Input id={`ends-${coupon.id}`} name="endsAt" type="date" defaultValue={dateInput(coupon.endsAt)} />
                      </Field>
                      <Field label="Description" htmlFor={`description-${coupon.id}`} className="sm:col-span-2">
                        <Textarea id={`description-${coupon.id}`} name="description" rows={2} defaultValue={coupon.description ?? ""} />
                      </Field>
                      <label className="flex items-center gap-2 text-xs text-navy-700">
                        <Checkbox name="isActive" defaultChecked={coupon.isActive} /> Actif
                      </label>
                      <div className="lg:col-span-4">
                        <SubmitButton size="sm" pendingLabel="Mise à jour…">
                          Enregistrer les modifications
                        </SubmitButton>
                      </div>
                    </form>
                  </details>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-navy-400">
        Les codes sont vérifiés côté serveur au moment de la réservation.{" "}
        <Link href="/fields" className="font-semibold text-pitch-700 hover:underline">
          Voir le catalogue
        </Link>
      </p>
    </div>
  );
}
