import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, CreditCard, Percent, ReceiptText, Wallet } from "lucide-react";
import { settleCommissionAction } from "@/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { formatInstant } from "@/lib/dates";
import { requireAdmin } from "@/lib/guards";
import { PAYMENT_METHOD_LABELS, PAYMENT_PROVIDER_LABELS } from "@/lib/labels";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Paiements & commissions" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("/admin/payments");
  const params = await searchParams;
  const error = single(params.error);
  const success = single(params.success);
  const commissionStatus = single(params.commission);

  const [payments, paidAgg, refundsAgg, commissions, commissionTotals] = await Promise.all([
    db.payment.findMany({
      include: {
        booking: {
          include: {
            field: { include: { facility: { select: { name: true, timezone: true } } } },
          },
        },
        refunds: { select: { id: true, amount: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
    db.payment.aggregate({
      where: { status: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] } },
      _sum: { amount: true, amountRefunded: true },
      _count: { _all: true },
    }),
    db.refund.aggregate({
      where: { status: { in: ["REQUESTED", "APPROVED", "PROCESSED"] } },
      _sum: { amount: true },
    }),
    db.commission.findMany({
      where:
        commissionStatus && ["PENDING", "INVOICED", "PAID"].includes(commissionStatus)
          ? { status: commissionStatus as "PENDING" | "INVOICED" | "PAID" }
          : undefined,
      include: {
        owner: { select: { businessName: true } },
        booking: { select: { reference: true, customerName: true, startsAt: true, currency: true } },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 60,
    }),
    db.commission.groupBy({
      by: ["status"],
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);

  const totalFor = (status: string) =>
    commissionTotals.find((row) => row.status === status)?._sum.amount ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Paiements & commissions"
        description="Flux encaissés sur la plateforme et suivi des commissions dues par les gérants."
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/refunds">
              <ReceiptText aria-hidden /> Remboursements
            </Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <Alert tone="info">
        Les paiements en ligne de la démonstration passent par le prestataire <strong>simulé</strong>. Aucun débit réel
        n&apos;est effectué. Les paiements manuels sont enregistrés par les gérants.
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Encaisse nette"
          value={formatCents(toCents(paidAgg._sum.amount) - toCents(paidAgg._sum.amountRefunded))}
          hint={`${paidAgg._count._all} paiement(s)`}
          icon={<Wallet className="size-4" aria-hidden />}
        />
        <StatCard
          label="Remboursements"
          value={formatCents(toCents(refundsAgg._sum.amount))}
          hint="demandés ou traités"
          icon={<ReceiptText className="size-4" aria-hidden />}
        />
        <StatCard
          label="Commissions en attente"
          value={formatCents(toCents(totalFor("PENDING")))}
          hint="à facturer aux gérants"
          icon={<Percent className="size-4" aria-hidden />}
        />
        <StatCard
          label="Commissions facturées"
          value={formatCents(toCents(totalFor("INVOICED")))}
          hint={`${formatCents(toCents(totalFor("PAID")))} déjà réglées`}
          icon={<Banknote className="size-4" aria-hidden />}
        />
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Percent className="size-4 text-pitch-700" aria-hidden /> Commissions
            </CardTitle>
            <p className="text-xs text-navy-400">Créées à chaque encaissement, recalculées en cas de remboursement.</p>
          </div>
          <form action="/admin/payments" method="get" className="flex items-end gap-2">
            <Select name="commission" defaultValue={commissionStatus ?? ""} className="h-9 w-40 text-xs" aria-label="Statut commission">
              <option value="">Toutes</option>
              <option value="PENDING">En attente</option>
              <option value="INVOICED">Facturées</option>
              <option value="PAID">Réglées</option>
            </Select>
            <Button type="submit" variant="outline" size="sm" className="h-9">
              Filtrer
            </Button>
          </form>
        </CardHeader>
        <CardContent className="p-0">
          {commissions.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-navy-400">Aucune commission sur cette sélection.</p>
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Réservation</TH>
                  <TH>Gérant</TH>
                  <TH>Client</TH>
                  <TH>Taux</TH>
                  <TH className="text-end">Commission</TH>
                  <TH>Statut</TH>
                  <TH>Créée</TH>
                  <TH className="text-end">Action</TH>
                </tr>
              </THead>
              <TBody>
                {commissions.map((commission) => (
                  <TR key={commission.id}>
                    <TD className="font-mono text-[10px] font-semibold text-navy-700">{commission.booking.reference}</TD>
                    <TD className="text-xs text-navy-700">{commission.owner.businessName}</TD>
                    <TD className="text-xs text-navy-600">{commission.booking.customerName}</TD>
                    <TD className="text-xs text-navy-500">{Number(commission.rate).toFixed(2)} %</TD>
                    <TD className="text-end text-xs font-bold text-navy-900">
                      {formatCents(toCents(commission.amount), commission.currency)}
                    </TD>
                    <TD>
                      <StatusBadge status={commission.status} type="payment" />
                    </TD>
                    <TD className="text-[10px] text-navy-400">
                      {formatInstant(commission.createdAt, "Africa/Casablanca", "fr", "d MMM yyyy")}
                    </TD>
                    <TD>
                      <div className="flex justify-end">
                        {commission.status !== "PAID" ? (
                          <form action={settleCommissionAction} className="flex items-center gap-1">
                            <input type="hidden" name="commissionId" value={commission.id} />
                            <input type="hidden" name="status" value={commission.status === "PENDING" ? "INVOICED" : "PAID"} />
                            <SubmitButton size="sm" variant="outline" className="h-8 px-2 text-[10px]" pendingLabel="…">
                              {commission.status === "PENDING" ? "Facturer" : "Marquer réglée"}
                            </SubmitButton>
                          </form>
                        ) : (
                          <span className="text-[10px] text-pitch-700">Réglée</span>
                        )}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <CreditCard className="size-4 text-navy-400" aria-hidden /> Derniers paiements
          </CardTitle>
          <Badge variant="outline">{payments.length} ligne(s)</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {payments.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<CreditCard className="size-8" aria-hidden />}
                title="Aucun paiement"
                description="Les paiements apparaîtront ici dès la première réservation payée."
              />
            </div>
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Date</TH>
                  <TH>Réservation</TH>
                  <TH>Établissement</TH>
                  <TH>Moyen / prestataire</TH>
                  <TH>Statut</TH>
                  <TH className="text-end">Montant</TH>
                  <TH className="text-end">Remboursé</TH>
                </tr>
              </THead>
              <TBody>
                {payments.map((payment) => (
                  <TR key={payment.id}>
                    <TD className="text-[10px] text-navy-400">
                      {formatInstant(payment.createdAt, "Africa/Casablanca", "fr", "d MMM yyyy HH:mm")}
                    </TD>
                    <TD>
                      <p className="font-mono text-[10px] font-semibold text-navy-700">{payment.booking.reference}</p>
                      <p className="text-[10px] text-navy-400">{payment.booking.customerName}</p>
                    </TD>
                    <TD className="text-xs text-navy-600">
                      {payment.booking.field.facility.name}
                      <span className="block text-[10px] text-navy-400">{payment.booking.field.name}</span>
                    </TD>
                    <TD className="text-[11px] text-navy-600">
                      {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
                      <span className="block text-[10px] text-navy-400">
                        {PAYMENT_PROVIDER_LABELS[payment.provider] ?? payment.provider}
                      </span>
                    </TD>
                    <TD>
                      <StatusBadge status={payment.status} type="payment" />
                    </TD>
                    <TD className="text-end text-xs font-bold text-navy-900">
                      {formatCents(toCents(payment.amount), payment.currency)}
                    </TD>
                    <TD className="text-end text-xs text-navy-500">
                      {formatCents(toCents(payment.amountRefunded), payment.currency)}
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
