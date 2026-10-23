import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Calculator, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { deletePricingRuleAction, savePricingRuleAction } from "@/actions/owner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatusBadge } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { minutesToTime } from "@/lib/dates";
import { requireOwner } from "@/lib/guards";
import { DAY_LABELS, DAY_SHORT_LABELS } from "@/lib/labels";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Tarifs" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OwnerPricingPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireOwner("/owner/pricing"), searchParams]);
  const error = single(params.error);
  const success = single(params.success);
  const requestedField = single(params.field);

  const fields = await db.field.findMany({
    where: { facility: { ownerId: user.ownerId! } },
    include: {
      sport: { select: { name: true } },
      facility: { select: { name: true, currency: true } },
      pricingRules: { orderBy: [{ priority: "desc" }, { startMinute: "asc" }] },
    },
    orderBy: [{ facility: { name: "asc" } }, { name: "asc" }],
  });

  const selected = requestedField ? fields.filter((field) => field.id === requestedField) : fields;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Revenus"
        title="Grille tarifaire"
        description="Fixez vos prix par terrain, par jour et par plage horaire. La règle la plus prioritaire s'applique aux créneaux qui se chevauchent."
        actions={
          <Button asChild variant="outline">
            <Link href="/owner/fields">
              <Tag aria-hidden /> Gérer les terrains
            </Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <Alert tone="info" title="Comment le prix est calculé">
        Le moteur applique la règle active avec la priorité la plus élevée pour chaque créneau, puis additionne les
        créneaux réservés. Les heures de pointe et les week-ends peuvent donc remplacer le tarif standard.
      </Alert>

      {fields.length === 0 ? (
        <EmptyState
          icon={<Calculator className="size-8" aria-hidden />}
          title="Aucun terrain à tarifer"
          description="Créez un établissement et un terrain pour définir votre grille tarifaire."
          action={
            <Button asChild>
              <Link href="/owner/fields/new">Créer un terrain</Link>
            </Button>
          }
        />
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-wrap items-center gap-2 text-xs text-navy-500">
                <Badge variant="outline">{fields.length} terrain{fields.length > 1 ? "s" : ""}</Badge>
                <Badge variant="outline">{fields.reduce((total, field) => total + field.pricingRules.length, 0)} règles</Badge>
                {requestedField ? <Badge variant="green">Filtre actif</Badge> : null}
              </div>
              <form action="/owner/pricing" method="get" className="flex items-end gap-2">
                <div>
                  <label htmlFor="field" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                    Terrain
                  </label>
                  <Select id="field" name="field" defaultValue={requestedField ?? ""} className="h-10 w-56">
                    <option value="">Tous les terrains</option>
                    {fields.map((field) => (
                      <option key={field.id} value={field.id}>
                        {field.facility.name} — {field.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button type="submit" variant="secondary" size="sm" className="h-10">
                  Afficher
                </Button>
              </form>
            </CardContent>
          </Card>

          {selected.map((field) => {
            const currency = field.facility.currency;
            const activeRules = field.pricingRules.filter((rule) => rule.isActive);
            const lowest = activeRules.length
              ? Math.min(...activeRules.map((rule) => toCents(rule.pricePerHour as never)))
              : 0;

            return (
              <Card key={field.id}>
                <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                      {field.name}
                      <StatusBadge status={field.status} type="field" />
                    </CardTitle>
                    <p className="text-xs text-navy-400">
                      {field.facility.name} · {field.sport.name} · créneaux de {field.slotMinutes} min · dès{" "}
                      <strong className="text-navy-700">{formatCents(lowest, currency)}</strong>/h
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/owner/calendar?field=${field.id}`}>
                      <CalendarClock aria-hidden /> Planning
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent className="space-y-5">
                  {field.pricingRules.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                      Aucun tarif : le terrain ne peut pas être réservé. Ajoutez au moins une règle standard.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[760px] text-sm">
                        <thead>
                          <tr className="border-b border-navy-100 text-[10px] font-bold uppercase tracking-wide text-navy-400">
                            <th className="px-2 py-2 text-start">Règle</th>
                            <th className="px-2 py-2 text-start">Jour</th>
                            <th className="px-2 py-2 text-start">Plage</th>
                            <th className="px-2 py-2 text-end">Prix / h</th>
                            <th className="px-2 py-2 text-end">Priorité</th>
                            <th className="px-2 py-2 text-end">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-navy-100">
                          {field.pricingRules.map((rule) => (
                            <tr key={rule.id} className={rule.isActive ? "" : "opacity-60"}>
                              <td className="px-2 py-2.5">
                                <p className="font-semibold text-navy-800">{rule.label}</p>
                                <p className="flex items-center gap-1 text-[10px] text-navy-400">
                                  {rule.isPeak ? <Badge variant="amber">Pointe</Badge> : null}
                                  {rule.isActive ? null : <Badge variant="neutral">Inactive</Badge>}
                                </p>
                              </td>
                              <td className="px-2 py-2.5 text-xs text-navy-600">
                                {rule.dayOfWeek === null ? "Tous les jours" : DAY_LABELS[rule.dayOfWeek]}
                              </td>
                              <td className="px-2 py-2.5 text-xs text-navy-600">
                                {minutesToTime(rule.startMinute)}–{rule.endMinute >= 1440 ? "24:00" : minutesToTime(rule.endMinute)}
                              </td>
                              <td className="px-2 py-2.5 text-end text-xs font-bold text-navy-900">
                                {formatCents(toCents(rule.pricePerHour as never), rule.currency)}
                              </td>
                              <td className="px-2 py-2.5 text-end text-xs text-navy-500">{rule.priority}</td>
                              <td className="px-2 py-2.5">
                                <div className="flex items-center justify-end gap-1">
                                  <details className="relative">
                                    <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-navy-600 hover:bg-navy-50">
                                      <Pencil className="size-3.5" aria-hidden /> Modifier
                                    </summary>
                                    <div className="absolute end-0 z-20 mt-1 w-[22rem] rounded-2xl border border-navy-100 bg-white p-4 shadow-[var(--shadow-lift)]">
                                      <p className="mb-3 text-xs font-bold text-navy-800">Modifier « {rule.label} »</p>
                                      <form action={savePricingRuleAction} className="space-y-3">
                                        <input type="hidden" name="fieldId" value={field.id} />
                                        <input type="hidden" name="ruleId" value={rule.id} />
                                        <Field label="Libellé" htmlFor={`label-${rule.id}`}>
                                          <Input id={`label-${rule.id}`} name="label" defaultValue={rule.label} required />
                                        </Field>
                                        <div className="grid grid-cols-2 gap-2">
                                          <Field label="Début" htmlFor={`start-${rule.id}`}>
                                            <Input
                                              id={`start-${rule.id}`}
                                              name="startTime"
                                              type="time"
                                              defaultValue={minutesToTime(rule.startMinute)}
                                              required
                                            />
                                          </Field>
                                          <Field label="Fin" htmlFor={`end-${rule.id}`}>
                                            <Input
                                              id={`end-${rule.id}`}
                                              name="endTime"
                                              type="time"
                                              defaultValue={rule.endMinute >= 1440 ? "23:59" : minutesToTime(rule.endMinute)}
                                              required
                                            />
                                          </Field>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                          <Field label="Prix / h" htmlFor={`price-${rule.id}`}>
                                            <Input
                                              id={`price-${rule.id}`}
                                              name="pricePerHour"
                                              type="number"
                                              step="0.01"
                                              min="0"
                                              defaultValue={Number(rule.pricePerHour)}
                                              required
                                            />
                                          </Field>
                                          <Field label="Priorité" htmlFor={`priority-${rule.id}`}>
                                            <Input
                                              id={`priority-${rule.id}`}
                                              name="priority"
                                              type="number"
                                              min="0"
                                              max="100"
                                              defaultValue={rule.priority}
                                            />
                                          </Field>
                                        </div>
                                        <Field label="Jour" htmlFor={`day-${rule.id}`}>
                                          <Select
                                            id={`day-${rule.id}`}
                                            name="dayOfWeek"
                                            defaultValue={rule.dayOfWeek === null ? "all" : String(rule.dayOfWeek)}
                                          >
                                            <option value="all">Tous les jours</option>
                                            {DAY_LABELS.map((label, index) => (
                                              <option key={label} value={index}>
                                                {label}
                                              </option>
                                            ))}
                                          </Select>
                                        </Field>
                                        <label className="flex items-center gap-2 text-xs text-navy-700">
                                          <Checkbox name="isPeak" defaultChecked={rule.isPeak} /> Heure de pointe
                                        </label>
                                        <SubmitButton size="sm" className="w-full" pendingLabel="Mise à jour…">
                                          Enregistrer
                                        </SubmitButton>
                                      </form>
                                    </div>
                                  </details>
                                  <form action={deletePricingRuleAction}>
                                    <input type="hidden" name="fieldId" value={field.id} />
                                    <input type="hidden" name="ruleId" value={rule.id} />
                                    <SubmitButton
                                      size="icon"
                                      variant="ghost"
                                      className="size-8 text-red-600 hover:bg-red-50"
                                      aria-label={`Supprimer ${rule.label}`}
                                      pendingLabel=""
                                    >
                                      <Trash2 className="size-3.5" aria-hidden />
                                    </SubmitButton>
                                  </form>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="rounded-2xl border border-navy-100 bg-navy-50/40 p-4">
                    <p className="mb-3 flex items-center gap-1.5 text-xs font-bold text-navy-800">
                      <Plus className="size-3.5 text-pitch-700" aria-hidden /> Ajouter une règle à {field.name}
                    </p>
                    <form action={savePricingRuleAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
                      <input type="hidden" name="fieldId" value={field.id} />
                      <Field label="Libellé" htmlFor={`new-label-${field.id}`} className="lg:col-span-2">
                        <Input id={`new-label-${field.id}`} name="label" placeholder="Soirée, week-end…" required />
                      </Field>
                      <Field label="Jour" htmlFor={`new-day-${field.id}`}>
                        <Select id={`new-day-${field.id}`} name="dayOfWeek" defaultValue="all">
                          <option value="all">Tous</option>
                          {DAY_SHORT_LABELS.map((label, index) => (
                            <option key={label} value={index}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Début" htmlFor={`new-start-${field.id}`}>
                        <Input id={`new-start-${field.id}`} name="startTime" type="time" defaultValue="08:00" required />
                      </Field>
                      <Field label="Fin" htmlFor={`new-end-${field.id}`}>
                        <Input id={`new-end-${field.id}`} name="endTime" type="time" defaultValue="23:00" required />
                      </Field>
                      <Field label="Prix / h" htmlFor={`new-price-${field.id}`}>
                        <Input
                          id={`new-price-${field.id}`}
                          name="pricePerHour"
                          type="number"
                          min="0"
                          step="0.01"
                          defaultValue={activeRules.length ? Number(activeRules[0].pricePerHour) : 200}
                          required
                        />
                      </Field>
                      <Field label="Priorité" htmlFor={`new-priority-${field.id}`}>
                        <Input id={`new-priority-${field.id}`} name="priority" type="number" min="0" max="100" defaultValue={0} />
                      </Field>
                      <label className="flex h-11 items-center gap-2 text-xs text-navy-700">
                        <Checkbox name="isPeak" /> Pointe
                      </label>
                      <div className="lg:col-span-2">
                        <SubmitButton size="sm" className="w-full" pendingLabel="Ajout…">
                          <Plus aria-hidden /> Ajouter
                        </SubmitButton>
                      </div>
                    </form>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </>
      )}
    </div>
  );
}
