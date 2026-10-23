import type { Metadata } from "next";
import Link from "next/link";
import { CalendarOff, CalendarRange, Clock3, Gauge, Plus, Trash2 } from "lucide-react";
import { createExceptionAction, deleteExceptionAction, saveOpeningHoursAction } from "@/actions/owner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { formatInstant, formatInstantTime, minutesToTime } from "@/lib/dates";
import { requireOwner } from "@/lib/guards";
import { DAY_LABELS, EXCEPTION_TYPE_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Disponibilités" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export default async function OwnerAvailabilityPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireOwner("/owner/availability"), searchParams]);
  const error = single(params.error);
  const success = single(params.success);
  const requestedFacility = single(params.facility);

  const facilities = await db.facility.findMany({
    where: { ownerId: user.ownerId! },
    include: {
      fields: { select: { id: true, name: true, status: true }, orderBy: { name: "asc" } },
      openingHours: { orderBy: { dayOfWeek: "asc" } },
      exceptions: {
        orderBy: { startsAt: "desc" },
        take: 40,
        include: { field: { select: { name: true } } },
      },
    },
    orderBy: { name: "asc" },
  });

  const facility = facilities.find((item) => item.id === requestedFacility) ?? facilities[0] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Planning"
        title="Disponibilités"
        description="Définissez vos horaires d'ouverture hebdomadaires et bloquez les fermetures, maintenances ou créneaux ponctuels."
        actions={
          facility ? (
            <Button asChild variant="outline">
              <Link href={`/owner/calendar?facility=${facility.id}`}>
                <CalendarRange aria-hidden /> Voir le planning
              </Link>
            </Button>
          ) : undefined
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      {facilities.length === 0 ? (
        <EmptyState
          icon={<Gauge className="size-8" aria-hidden />}
          title="Aucun établissement"
          description="Créez un établissement pour configurer ses horaires et ses indisponibilités."
          action={
            <Button asChild>
              <Link href="/owner/fields/new">Créer un établissement</Link>
            </Button>
          }
        />
      ) : (
        <>
          {facilities.length > 1 ? (
            <Card>
              <CardContent className="flex flex-wrap items-end gap-2 pt-5">
                {facilities.map((item) => (
                  <Button
                    key={item.id}
                    asChild
                    size="sm"
                    variant={facility?.id === item.id ? "secondary" : "outline"}
                  >
                    <Link href={`/owner/availability?facility=${item.id}`}>{item.name}</Link>
                  </Button>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {facility ? (
            <>
              <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr] xl:items-start">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Clock3 className="size-4 text-pitch-700" aria-hidden /> Horaires d&apos;ouverture
                    </CardTitle>
                    <p className="text-xs text-navy-400">
                      {facility.name} · fuseau {facility.timezone}. Un créneau ne peut être réservé qu&apos;à
                      l&apos;intérieur de ces horaires.
                    </p>
                  </CardHeader>
                  <CardContent>
                    <form action={saveOpeningHoursAction} className="space-y-2.5">
                      <input type="hidden" name="facilityId" value={facility.id} />
                      {DAY_ORDER.map((day) => {
                        const row = facility.openingHours.find((item) => item.dayOfWeek === day);
                        return (
                          <div
                            key={day}
                            className="grid grid-cols-[minmax(80px,1fr)_auto_auto_auto] items-center gap-2 rounded-xl border border-navy-100 px-3 py-2"
                          >
                            <span className="text-xs font-semibold text-navy-700">{DAY_LABELS[day]}</span>
                            <Input
                              aria-label={`Ouverture ${DAY_LABELS[day]}`}
                              name={`opens-${day}`}
                              type="time"
                              defaultValue={minutesToTime(row?.opensMinute ?? 480)}
                              className="h-9 w-28"
                            />
                            <Input
                              aria-label={`Fermeture ${DAY_LABELS[day]}`}
                              name={`closes-${day}`}
                              type="time"
                              defaultValue={
                                (row?.closesMinute ?? 1380) >= 1440 ? "23:59" : minutesToTime(row?.closesMinute ?? 1380)
                              }
                              className="h-9 w-28"
                            />
                            <label className="flex items-center gap-1.5 text-[11px] text-navy-500">
                              <Checkbox name={`closed-${day}`} defaultChecked={row?.isClosed ?? false} /> Fermé
                            </label>
                          </div>
                        );
                      })}
                      <div className="pt-2">
                        <SubmitButton pendingLabel="Enregistrement…">Enregistrer les horaires</SubmitButton>
                      </div>
                    </form>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <CalendarOff className="size-4 text-red-500" aria-hidden /> Bloquer une période
                    </CardTitle>
                    <p className="text-xs text-navy-400">
                      Fermeture complète, maintenance d&apos;un terrain ou créneau exceptionnel.
                    </p>
                  </CardHeader>
                  <CardContent>
                    <form action={createExceptionAction} className="grid gap-3 sm:grid-cols-2">
                      <input type="hidden" name="facilityId" value={facility.id} />
                      <Field label="Type" htmlFor="type">
                        <Select id="type" name="type" defaultValue="CLOSURE">
                          {Object.entries(EXCEPTION_TYPE_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Terrain concerné" htmlFor="fieldId">
                        <Select id="fieldId" name="fieldId" defaultValue="">
                          <option value="">Tout l&apos;établissement</option>
                          {facility.fields.map((field) => (
                            <option key={field.id} value={field.id}>
                              {field.name}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Du" htmlFor="date">
                        <Input id="date" name="date" type="date" required />
                      </Field>
                      <Field label="Au (optionnel)" htmlFor="endDate" hint="Pour une période de plusieurs jours.">
                        <Input id="endDate" name="endDate" type="date" />
                      </Field>
                      <Field label="Heure de début" htmlFor="startTime" hint="Ignorée pour une fermeture multi-jours.">
                        <Input id="startTime" name="startTime" type="time" defaultValue="08:00" />
                      </Field>
                      <Field label="Heure de fin" htmlFor="endTime">
                        <Input id="endTime" name="endTime" type="time" defaultValue="23:00" />
                      </Field>
                      <Field label="Motif" htmlFor="reason" className="sm:col-span-2">
                        <Textarea id="reason" name="reason" rows={2} placeholder="Tournoi, entretien de la pelouse…" />
                      </Field>
                      <div className="sm:col-span-2">
                        <SubmitButton className="w-full" pendingLabel="Enregistrement…">
                          <Plus aria-hidden /> Enregistrer l&apos;indisponibilité
                        </SubmitButton>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">Indisponibilités ({facility.exceptions.length})</CardTitle>
                    <p className="text-xs text-navy-400">Les 40 plus récentes. Les créneaux concernés sont retirés de la réservation en ligne.</p>
                  </div>
                  <Badge variant="outline">{facility.name}</Badge>
                </CardHeader>
                <CardContent className="p-0">
                  {facility.exceptions.length === 0 ? (
                    <p className="px-5 pb-5 text-sm text-navy-400">Aucune indisponibilité enregistrée.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-sm">
                        <thead className="bg-navy-50/70">
                          <tr className="text-[10px] font-bold uppercase tracking-wide text-navy-500">
                            <th className="px-4 py-2.5 text-start">Type</th>
                            <th className="px-4 py-2.5 text-start">Période</th>
                            <th className="px-4 py-2.5 text-start">Portée</th>
                            <th className="px-4 py-2.5 text-start">Motif</th>
                            <th className="px-4 py-2.5 text-end">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-navy-100">
                          {facility.exceptions.map((exception) => (
                            <tr key={exception.id}>
                              <td className="px-4 py-3">
                                <Badge variant={exception.type === "SPECIAL_HOURS" ? "blue" : "amber"}>
                                  {EXCEPTION_TYPE_LABELS[exception.type] ?? exception.type}
                                </Badge>
                              </td>
                              <td className="px-4 py-3 text-xs text-navy-700">
                                {formatInstant(exception.startsAt, facility.timezone, "fr", "d MMM yyyy")}
                                {exception.startsAt.getTime() !== exception.endsAt.getTime() ? (
                                  <>
                                    {exception.startMinute !== null
                                      ? ` · ${minutesToTime(exception.startMinute)}–${
                                          exception.endMinute ? minutesToTime(exception.endMinute) : "24:00"
                                        }`
                                      : exception.endsAt.getTime() - exception.startsAt.getTime() > 24 * 60 * 60 * 1000
                                        ? ` → ${formatInstant(exception.endsAt, facility.timezone, "fr", "d MMM yyyy")}`
                                        : null}
                                  </>
                                ) : null}
                              </td>
                              <td className="px-4 py-3 text-xs text-navy-600">
                                {exception.field?.name ?? "Tout l'établissement"}
                              </td>
                              <td className="px-4 py-3 text-xs text-navy-500">{exception.reason ?? "—"}</td>
                              <td className="px-4 py-3 text-end">
                                <form action={deleteExceptionAction}>
                                  <input type="hidden" name="facilityId" value={facility.id} />
                                  <input type="hidden" name="exceptionId" value={exception.id} />
                                  <SubmitButton
                                    size="icon"
                                    variant="ghost"
                                    className="size-8 text-red-600 hover:bg-red-50"
                                    aria-label="Supprimer l'indisponibilité"
                                    pendingLabel=""
                                  >
                                    <Trash2 className="size-3.5" aria-hidden />
                                  </SubmitButton>
                                </form>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              <p className="flex items-center gap-1.5 text-[11px] text-navy-400">
                <Clock3 className="size-3.5" aria-hidden /> Dernière vérification :{" "}
                {formatInstantTime(new Date(), facility.timezone)} ({facility.timezone})
              </p>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
