import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, CreditCard, Download, Filter, HandCoins, ReceiptText, Search, Undo2 } from "lucide-react";
import { recordPaymentAction, refundPaymentAction } from "@/actions/owner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TBody, TD, TH, THead, TR, TableEmpty } from "@/components/ui/table";
import { db } from "@/lib/db";
import { formatInstant } from "@/lib/dates";
import { requireOwner } from "@/lib/guards";
import { PAYMENT_METHOD_LABELS, PAYMENT_PROVIDER_LABELS } from "@/lib/labels";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Paiements" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const PAYMENT_STATUSES = ["PENDING", "AUTHORIZED", "PAID", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED"] as const;
const METHODS = ["CARD", "CASH", "BANK_TRANSFER", "WALLET"] as const;

export default async function OwnerPaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireOwner("/owner/payments"), searchParams]);
  const error = single(params.error);
  const success = single(params.success);
  const q = single(params.q)?.trim();
  const status = single(params.status);
  const method = single(params.method);
  const focusBooking = single(params.booking);

  const where = {
    booking: {
      field: { facility: { ownerId: user.ownerId! } },
      ...(q
        ? {
            OR: [
              { reference: { contains: q, mode: "insensitive" as const } },
              { customerName: { contains: q, mode: "insensitive" as const } },
              { customerEmail: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    ...(status && PAYMENT_STATUSES.includes(status as (typeof PAYMENT_STATUSES)[number])
      ? { status: status as (typeof PAYMENT_STATUSES)[number] }
      : {}),
    ...(method && METHODS.includes(method as (typeof METHODS)[number])
      ? { method: method as (typeof METHODS)[number] }
      : {}),
  };

  const [payments, paidAgg, refundedAgg, dueBookings, pendingRefunds] = await Promise.all([
    db.payment.findMany({
      where,
      include: {
        booking: {
          include: {
            field: { include: { facility: { select: { name: true, timezone: true } } } },
            customer: { select: { name: true, email: true } },
          },
        },
        refunds: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.payment.aggregate({
      where: {
        booking: { field: { facility: { ownerId: user.ownerId! } } },
        status: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] },
      },
      _sum: { amount: true, amountRefunded: true },
      _count: { _all: true },
    }),
    db.refund.aggregate({
      where: {
        booking: { field: { facility: { ownerId: user.ownerId! } } },
        status: { in: ["REQUESTED", "APPROVED", "PROCESSED"] },
      },
      _sum: { amount: true },
    }),
    db.booking.findMany({
      where: {
        field: { facility: { ownerId: user.ownerId! } },
        amountDue: { gt: 0 },
        status: { in: ["PENDING", "CONFIRMED", "COMPLETED"] },
      },
      include: { field: { include: { facility: { select: { name: true, timezone: true } } } } },
      orderBy: [{ startsAt: "asc" }],
      take: 12,
    }),
    db.refund.findMany({
      where: {
        booking: { field: { facility: { ownerId: user.ownerId! } } },
        status: { in: ["REQUESTED", "APPROVED", "PROCESSED", "FAILED"] },
      },
      include: {
        booking: { select: { reference: true, customerName: true, currency: true } },
        payment: { select: { method: true, provider: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
  ]);

  const paidCents = Math.max(0, toCents(paidAgg._sum.amount) - toCents(paidAgg._sum.amountRefunded));
  const dueCents = dueBookings.reduce((total, booking) => total + toCents(booking.amountDue), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Paiements"
        description="Encaissements en ligne et au guichet, soldes restants et remboursements de vos terrains."
        actions={
          <Button asChild variant="outline">
            <Link href="/api/owner/reports/export?type=payments">
              <Download aria-hidden /> Exporter CSV
            </Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <Alert tone="info">
        En démonstration, les paiements en ligne utilisent le prestataire <strong>simulé</strong>. Les encaissements
        espèces, carte au terminal et virements sont enregistrés manuellement et ne débitent aucun compte réel.
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Net encaissé"
          value={formatCents(paidCents)}
          hint={`${paidAgg._count._all} paiement${paidAgg._count._all > 1 ? "s" : ""}`}
          icon={<Banknote className="size-4" aria-hidden />}
        />
        <StatCard
          label="Reste à encaisser"
          value={formatCents(dueCents)}
          hint={`${dueBookings.length} réservation${dueBookings.length > 1 ? "s" : ""} en attente`}
          icon={<HandCoins className="size-4" aria-hidden />}
        />
        <StatCard
          label="Remboursements"
          value={formatCents(toCents(refundedAgg._sum.amount))}
          hint={`${pendingRefunds.length} mouvement${pendingRefunds.length > 1 ? "s" : ""} récents`}
          icon={<Undo2 className="size-4" aria-hidden />}
        />
        <StatCard
          label="Commission"
          value="5 %"
          hint="prélevée sur les montants encaissés"
          icon={<PercentIcon />}
        />
      </div>

      {dueBookings.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HandCoins className="size-4 text-pitch-700" aria-hidden /> Soldes à encaisser
            </CardTitle>
            <p className="text-xs text-navy-400">
              Enregistrez un paiement manuel pour solder une réservation. Le solde et la commission sont recalculés
              automatiquement.
            </p>
          </CardHeader>
          <CardContent className="grid gap-3 lg:grid-cols-2">
            {dueBookings.map((booking) => {
              const timezone = booking.field.facility.timezone;
              return (
                <div
                  key={booking.id}
                  className={
                    focusBooking === booking.id
                      ? "rounded-2xl border-2 border-pitch-400 bg-pitch-50/40 p-4"
                      : "rounded-2xl border border-navy-100 p-4"
                  }
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-navy-900">{booking.customerName}</p>
                      <p className="truncate text-[11px] text-navy-400">
                        {booking.reference} · {booking.field.name} · {booking.field.facility.name}
                      </p>
                      <p className="text-[11px] text-navy-400">
                        {formatInstant(booking.startsAt, timezone, "fr", "EEE d MMM · HH:mm")}
                      </p>
                    </div>
                    <div className="text-end">
                      <StatusBadge status={booking.status} />
                      <p className="mt-1 text-sm font-extrabold text-amber-600">
                        {formatCents(toCents(booking.amountDue), booking.currency)}
                      </p>
                      <p className="text-[10px] text-navy-400">sur {formatCents(toCents(booking.total), booking.currency)}</p>
                    </div>
                  </div>
                  <form action={recordPaymentAction} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <Field label="Montant" htmlFor={`amount-${booking.id}`}>
                      <Input
                        id={`amount-${booking.id}`}
                        name="amount"
                        type="number"
                        step="0.01"
                        min="0.01"
                        defaultValue={Number(booking.amountDue)}
                        required
                        className="h-9"
                      />
                    </Field>
                    <Field label="Moyen" htmlFor={`method-${booking.id}`}>
                      <Select id={`method-${booking.id}`} name="method" defaultValue="CASH" className="h-9">
                        <option value="CASH">Espèces</option>
                        <option value="CARD">Carte (terminal)</option>
                        <option value="BANK_TRANSFER">Virement</option>
                      </Select>
                    </Field>
                    <Field label="Référence" htmlFor={`reference-${booking.id}`}>
                      <Input id={`reference-${booking.id}`} name="reference" placeholder="Reçu n°" className="h-9 w-28" />
                    </Field>
                    <SubmitButton size="sm" className="h-9" pendingLabel="Encaissement…">
                      Encaisser
                    </SubmitButton>
                  </form>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-5">
          <form action="/owner/payments" method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div className="lg:col-span-2">
              <label htmlFor="q" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Recherche
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-400" aria-hidden />
                <Input id="q" name="q" defaultValue={q ?? ""} placeholder="Référence, client, e-mail…" className="h-10 ps-9" />
              </div>
            </div>
            <div>
              <label htmlFor="status" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Statut
              </label>
              <Select id="status" name="status" defaultValue={status ?? ""} className="h-10">
                <option value="">Tous</option>
                {PAYMENT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="method" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Moyen
              </label>
              <Select id="method" name="method" defaultValue={method ?? ""} className="h-10">
                <option value="">Tous</option>
                {METHODS.map((value) => (
                  <option key={value} value={value}>
                    {PAYMENT_METHOD_LABELS[value] ?? value}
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

      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">Journal des paiements</CardTitle>
          <Badge variant="outline">{payments.length} ligne{payments.length > 1 ? "s" : ""}</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {payments.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<CreditCard className="size-8" aria-hidden />}
                title="Aucun paiement trouvé"
                description="Les paiements en ligne et manuels apparaîtront ici."
              />
            </div>
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Paiement</TH>
                  <TH>Réservation</TH>
                  <TH>Client</TH>
                  <TH>Moyen</TH>
                  <TH>Statut</TH>
                  <TH className="text-end">Montant</TH>
                  <TH className="text-end">Remboursé</TH>
                  <TH className="text-end">Action</TH>
                </tr>
              </THead>
              <TBody>
                {payments.map((payment) => {
                  const remaining = Math.max(0, toCents(payment.amount) - toCents(payment.amountRefunded));
                  return (
                    <TR key={payment.id}>
                      <TD>
                        <p className="text-xs font-semibold text-navy-800">
                          {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
                        </p>
                        <p className="text-[10px] text-navy-400">
                          {PAYMENT_PROVIDER_LABELS[payment.provider] ?? payment.provider} ·{" "}
                          {formatInstant(payment.createdAt, "Africa/Casablanca", "fr", "d MMM yyyy HH:mm")}
                        </p>
                        {payment.providerRef ? (
                          <p className="truncate font-mono text-[9px] text-navy-300" title={payment.providerRef}>
                            {payment.providerRef}
                          </p>
                        ) : null}
                      </TD>
                      <TD>
                        <p className="font-mono text-[10px] font-semibold text-navy-700">{payment.booking.reference}</p>
                        <p className="text-[10px] text-navy-400">{payment.booking.field.name}</p>
                      </TD>
                      <TD>
                        <p className="text-xs font-semibold text-navy-800">{payment.booking.customerName}</p>
                        <p className="text-[10px] text-navy-400">{payment.booking.customer.email}</p>
                      </TD>
                      <TD className="text-xs text-navy-600">{PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}</TD>
                      <TD>
                        <StatusBadge status={payment.status} type="payment" />
                      </TD>
                      <TD className="text-end text-xs font-bold text-navy-900">
                        {formatCents(toCents(payment.amount), payment.currency)}
                      </TD>
                      <TD className="text-end text-xs text-navy-500">
                        {formatCents(toCents(payment.amountRefunded), payment.currency)}
                      </TD>
                      <TD>
                        <div className="flex justify-end">
                          {remaining > 0 && ["PAID", "PARTIALLY_REFUNDED"].includes(payment.status) ? (
                            <details className="relative">
                              <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-navy-600 hover:bg-navy-50">
                                <Undo2 className="size-3.5" aria-hidden /> Rembourser
                              </summary>
                              <form
                                action={refundPaymentAction}
                                className="absolute end-0 z-20 mt-1 w-64 space-y-2 rounded-2xl border border-navy-100 bg-white p-3 shadow-[var(--shadow-lift)]"
                              >
                                <input type="hidden" name="paymentId" value={payment.id} />
                                <p className="text-xs font-semibold text-navy-700">
                                  Rembourser {formatCents(remaining, payment.currency)} max.
                                </p>
                                <Field label="Montant" htmlFor={`refund-${payment.id}`}>
                                  <Input
                                    id={`refund-${payment.id}`}
                                    name="amount"
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    max={(remaining / 100).toFixed(2)}
                                    defaultValue={(remaining / 100).toFixed(2)}
                                    required
                                  />
                                </Field>
                                <Field label="Motif" htmlFor={`reason-${payment.id}`}>
                                  <Input id={`reason-${payment.id}`} name="reason" required minLength={3} placeholder="Annulation…" />
                                </Field>
                                <SubmitButton size="sm" variant="danger" className="w-full" pendingLabel="Traitement…">
                                  Confirmer
                                </SubmitButton>
                              </form>
                            </details>
                          ) : (
                            <span className="text-[10px] text-navy-300">—</span>
                          )}
                        </div>
                      </TD>
                    </TR>
                  );
                })}
                {payments.length === 0 ? <TableEmpty colSpan={8}>Aucun paiement.</TableEmpty> : null}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ReceiptText className="size-4 text-navy-400" aria-hidden /> Remboursements récents
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {pendingRefunds.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-navy-400">Aucun remboursement enregistré.</p>
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Réservation</TH>
                  <TH>Client</TH>
                  <TH>Motif</TH>
                  <TH>Statut</TH>
                  <TH className="text-end">Montant</TH>
                  <TH className="text-end">Date</TH>
                </tr>
              </THead>
              <TBody>
                {pendingRefunds.map((refund) => (
                  <TR key={refund.id}>
                    <TD className="font-mono text-[10px] text-navy-700">{refund.booking.reference}</TD>
                    <TD className="text-xs text-navy-700">{refund.booking.customerName}</TD>
                    <TD className="max-w-56 truncate text-xs text-navy-500" title={refund.reason ?? ""}>
                      {refund.reason ?? "—"}
                    </TD>
                    <TD>
                      <StatusBadge status={refund.status} type="refund" />
                    </TD>
                    <TD className="text-end text-xs font-bold text-navy-900">
                      {formatCents(toCents(refund.amount), refund.currency)}
                    </TD>
                    <TD className="text-end text-[10px] text-navy-400">
                      {formatInstant(refund.createdAt, "Africa/Casablanca", "fr", "d MMM yyyy")}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function PercentIcon() {
  return <span className="text-xs font-extrabold">%</span>;
}
