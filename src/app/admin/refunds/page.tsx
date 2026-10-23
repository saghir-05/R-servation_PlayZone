import type { Metadata } from "next";
import Link from "next/link";
import { Check, ReceiptText, Undo2, X } from "lucide-react";
import { processRefundAction, rejectRefundAction } from "@/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { formatInstant } from "@/lib/dates";
import { requireAdmin } from "@/lib/guards";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Remboursements" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const STATUSES = ["REQUESTED", "APPROVED", "PROCESSED", "REJECTED", "FAILED"] as const;

export default async function AdminRefundsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("/admin/refunds");
  const params = await searchParams;
  const error = single(params.error);
  const success = single(params.success);
  const status = single(params.status);

  const where =
    status && STATUSES.includes(status as (typeof STATUSES)[number])
      ? { status: status as (typeof STATUSES)[number] }
      : undefined;

  const [refunds, requestedAgg, processedAgg, failedCount] = await Promise.all([
    db.refund.findMany({
      where,
      include: {
        booking: {
          include: {
            field: { include: { facility: { select: { name: true, timezone: true } } } },
          },
        },
        payment: { select: { method: true, provider: true, status: true, providerRef: true } },
        requestedBy: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.refund.aggregate({ where: { status: { in: ["REQUESTED", "APPROVED"] } }, _sum: { amount: true }, _count: { _all: true } }),
    db.refund.aggregate({ where: { status: "PROCESSED" }, _sum: { amount: true }, _count: { _all: true } }),
    db.refund.count({ where: { status: "FAILED" } }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Remboursements"
        description="Traitez les demandes de remboursement et suivez les remboursements effectués."
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/payments">
              <ReceiptText aria-hidden /> Paiements & commissions
            </Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="À traiter"
          value={requestedAgg._count._all}
          hint={formatCents(toCents(requestedAgg._sum.amount))}
          icon={<Undo2 className="size-4" aria-hidden />}
        />
        <StatCard
          label="Remboursés"
          value={processedAgg._count._all}
          hint={formatCents(toCents(processedAgg._sum.amount))}
          icon={<Check className="size-4" aria-hidden />}
        />
        <StatCard label="Échecs" value={failedCount} hint="à relancer manuellement" icon={<X className="size-4" aria-hidden />} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant={!status ? "secondary" : "outline"}>
          <Link href="/admin/refunds">Tous</Link>
        </Button>
        {STATUSES.map((value) => (
          <Button key={value} asChild size="sm" variant={status === value ? "secondary" : "outline"}>
            <Link href={`/admin/refunds?status=${value}`}>{value}</Link>
          </Button>
        ))}
      </div>

      {refunds.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="size-8" aria-hidden />}
          title="Aucun remboursement"
          description="Les demandes de remboursement apparaîtront ici."
        />
      ) : (
        <div className="space-y-4">
          {refunds.map((refund) => {
            const timezone = refund.booking.field.facility.timezone;
            return (
              <Card key={refund.id}>
                <CardContent className="space-y-3 pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-navy-900">
                        {formatCents(toCents(refund.amount), refund.currency)}
                        <StatusBadge status={refund.status} type="refund" />
                        <Badge variant="outline">{refund.payment.method}</Badge>
                      </p>
                      <p className="mt-1 text-[11px] text-navy-400">
                        {refund.booking.reference} · {refund.booking.customerName} ·{" "}
                        {refund.booking.field.name} ({refund.booking.field.facility.name})
                      </p>
                      <p className="text-[11px] text-navy-400">
                        Créneau {formatInstant(refund.booking.startsAt, timezone, "fr", "EEE d MMM yyyy · HH:mm")}
                      </p>
                    </div>
                    <div className="text-end text-[10px] text-navy-400">
                      <p>Demandé le {formatInstant(refund.createdAt, "Africa/Casablanca", "fr", "d MMM yyyy HH:mm")}</p>
                      {refund.processedAt ? (
                        <p>Traité le {formatInstant(refund.processedAt, "Africa/Casablanca", "fr", "d MMM yyyy HH:mm")}</p>
                      ) : null}
                      {refund.requestedBy ? <p>Par {refund.requestedBy.name}</p> : <p>Système / gérant</p>}
                    </div>
                  </div>

                  {refund.reason ? (
                    <p className="rounded-xl bg-navy-50 px-3 py-2 text-xs text-navy-600">
                      <strong>Motif :</strong> {refund.reason}
                    </p>
                  ) : null}
                  {refund.providerRef ? (
                    <p className="truncate font-mono text-[10px] text-navy-300">Réf. prestataire : {refund.providerRef}</p>
                  ) : null}

                  {["REQUESTED", "APPROVED", "FAILED"].includes(refund.status) ? (
                    <div className="flex flex-wrap items-end gap-3 border-t border-navy-100 pt-3">
                      <form action={processRefundAction}>
                        <input type="hidden" name="refundId" value={refund.id} />
                        <SubmitButton size="sm" pendingLabel="Traitement…">
                          <Check aria-hidden /> Traiter le remboursement
                        </SubmitButton>
                      </form>
                      <details className="relative">
                        <summary className="inline-flex h-9 cursor-pointer list-none items-center rounded-full border border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50">
                          Rejeter
                        </summary>
                        <form
                          action={rejectRefundAction}
                          className="absolute start-0 z-20 mt-1 w-72 space-y-2 rounded-2xl border border-navy-100 bg-white p-3 shadow-[var(--shadow-lift)]"
                        >
                          <input type="hidden" name="refundId" value={refund.id} />
                          <label htmlFor={`reason-${refund.id}`} className="block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                            Motif du rejet
                          </label>
                          <input
                            id={`reason-${refund.id}`}
                            name="reason"
                            required
                            minLength={3}
                            className="h-9 w-full rounded-xl border border-navy-200 px-3 text-xs focus:border-pitch-500 focus:outline-none focus:ring-2 focus:ring-pitch-500/20"
                            placeholder="Hors délai, créneau utilisé…"
                          />
                          <SubmitButton size="sm" variant="danger" className="w-full" pendingLabel="Rejet…">
                            Confirmer le rejet
                          </SubmitButton>
                        </form>
                      </details>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
