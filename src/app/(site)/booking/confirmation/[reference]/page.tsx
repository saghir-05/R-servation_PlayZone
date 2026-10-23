import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  MapPin,
  QrCode,
  ReceiptText,
  Star,
  XCircle,
} from "lucide-react";
import { cancelBookingAction, submitReviewAction } from "@/actions/customer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, DemoNotice, StatusBadge } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/form-controls";
import { db } from "@/lib/db";
import { formatDateKey, formatDateTime, formatInstantTime } from "@/lib/dates";
import { getCurrentUser } from "@/lib/guards";
import { formatMoney, toCents } from "@/lib/money";
import { PAYMENT_METHOD_LABELS, PAYMENT_PROVIDER_LABELS } from "@/lib/labels";

export const metadata: Metadata = {
  title: "Confirmation de réservation",
  robots: { index: false, follow: false },
};

export default async function BookingConfirmationPage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ reference }, query] = await Promise.all([params, searchParams]);
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(`/booking/confirmation/${reference}`)}`);

  const booking = await db.booking.findUnique({
    where: { reference },
    include: {
      field: { include: { sport: true, facility: true } },
      customer: { select: { id: true, name: true, email: true } },
      payments: { orderBy: { createdAt: "desc" } },
      refunds: { orderBy: { createdAt: "desc" } },
      review: true,
    },
  });

  if (!booking) notFound();

  const isOwner = Boolean(user.ownerId && booking.field.facility.ownerId === user.ownerId);
  const isAdmin = user.role === "SUPER_ADMIN";
  if (booking.customerId !== user.id && !isOwner && !isAdmin) {
    redirect("/forbidden");
  }

  const timezone = booking.field.facility.timezone;
  const localDate = formatDateKey(
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(booking.startsAt),
    "fr",
  );
  const time = formatInstantTime(booking.startsAt, timezone);
  const endTime = formatInstantTime(booking.endsAt, timezone);
  const dueCents = toCents(booking.amountDue);
  const simulated = booking.payments.some((payment) => payment.provider === "SIMULATED");
  const canCancel = booking.status === "PENDING" || booking.status === "CONFIRMED";
  const success = query.payment === "success";

  const calendarStart = booking.startsAt.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const calendarEnd = booking.endsAt.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const calendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`PlayZone — ${booking.field.name}`)}&dates=${calendarStart}/${calendarEnd}&details=${encodeURIComponent(`Réservation ${booking.reference} — ${booking.field.facility.name}`)}&location=${encodeURIComponent(booking.field.facility.address)}`;

  return (
    <div className="container-page max-w-4xl py-10">
      <div className="text-center">
        <span
          className={`mx-auto grid size-16 place-items-center rounded-full ${
            booking.status === "CANCELLED" || booking.status === "EXPIRED"
              ? "bg-red-50 text-red-500"
              : booking.status === "PENDING"
                ? "bg-amber-50 text-amber-600"
                : "bg-pitch-50 text-pitch-600"
          }`}
        >
          {booking.status === "CANCELLED" || booking.status === "EXPIRED" ? (
            <XCircle className="size-8" aria-hidden />
          ) : (
            <CheckCircle2 className="size-8" aria-hidden />
          )}
        </span>
        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">Référence {booking.reference}</p>
        <h1 className="mt-1 text-3xl font-extrabold text-navy-900">
          {booking.status === "CONFIRMED" || booking.status === "COMPLETED"
            ? "Votre terrain est réservé !"
            : booking.status === "PENDING"
              ? "Finalisez votre paiement"
              : "Réservation annulée"}
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-navy-500">
          {booking.status === "CONFIRMED"
            ? "Un e-mail de confirmation a été préparé. Retrouvez tous les détails ci-dessous et préparez vos crampons."
            : booking.status === "PENDING"
              ? "Votre créneau est bloqué temporairement. Finalisez le paiement pour le confirmer."
              : "Ce créneau a été libéré. Vous pouvez réserver un autre horaire à tout moment."}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <StatusBadge status={booking.status} />
          {simulated ? <Badge variant="amber">Paiement simulé — aucun débit réel</Badge> : null}
          {success ? <Badge variant="green">Paiement confirmé par le prestataire</Badge> : null}
        </div>
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <section className="surface overflow-hidden">
          <div className="border-b border-navy-100 bg-navy-50/60 px-5 py-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <CalendarCheck2 className="size-4 text-pitch-600" aria-hidden /> Détails de la réservation
            </h2>
          </div>
          <dl className="divide-y divide-navy-100 text-sm">
            <Detail label="Terrain" value={`${booking.field.name} · ${booking.field.sport.name}`} />
            <Detail label="Établissement" value={booking.field.facility.name} />
            <Detail
              label="Adresse"
              value={
                <span className="inline-flex items-start gap-1.5">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-navy-400" aria-hidden />
                  {booking.field.facility.address}, {booking.field.facility.city}
                </span>
              }
            />
            <Detail label="Date" value={localDate} />
            <Detail
              label="Horaire"
              value={
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 className="size-3.5 text-navy-400" aria-hidden />
                  {time} – {endTime} ({booking.durationMinutes} min)
                </span>
              }
            />
            <Detail label="Client" value={`${booking.customerName} · ${booking.customerEmail}`} />
            <Detail label="Téléphone" value={booking.customerPhone} />
            {booking.notes ? <Detail label="Notes" value={booking.notes} /> : null}
            <Detail label="Créée le" value={formatDateTime(booking.createdAt, timezone)} />
          </dl>

          {canCancel ? (
            <div className="border-t border-navy-100 bg-navy-50/40 p-5">
              <details className="group">
                <summary className="cursor-pointer text-xs font-semibold text-red-600 hover:underline">
                  Annuler cette réservation
                </summary>
                <form action={cancelBookingAction} className="mt-3 space-y-3">
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <input type="hidden" name="returnTo" value={`/booking/confirmation/${booking.reference}`} />
                  <div>
                    <Label htmlFor="cancel-reason">Motif (optionnel)</Label>
                    <Input id="cancel-reason" name="reason" maxLength={300} placeholder="Empêchement, changement de programme…" />
                  </div>
                  <p className="text-[11px] leading-relaxed text-navy-500">
                    Annulation gratuite jusqu&apos;à {booking.field.facility.cancellationHours} h avant le créneau.
                    Les paiements éligibles sont remboursés automatiquement.
                  </p>
                  <Button type="submit" variant="danger" size="sm">
                    Confirmer l&apos;annulation
                  </Button>
                </form>
              </details>
            </div>
          ) : null}
        </section>

        <div className="space-y-5">
          <section className="surface p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <ReceiptText className="size-4 text-pitch-600" aria-hidden /> Paiement
            </h2>
            <div className="mt-3 space-y-2 text-sm">
              <MoneyRow label="Sous-total" value={formatMoney(booking.subtotal, booking.currency)} />
              {toCents(booking.discount) > 0 ? (
                <MoneyRow label="Réduction" value={`− ${formatMoney(booking.discount, booking.currency)}`} tone="green" />
              ) : null}
              <MoneyRow label="Total" value={formatMoney(booking.total, booking.currency)} strong />
              <MoneyRow label="Payé" value={formatMoney(booking.amountPaid, booking.currency)} />
              <MoneyRow label="Reste à payer" value={formatMoney(booking.amountDue, booking.currency)} tone={dueCents > 0 ? "amber" : undefined} />
            </div>

            <div className="mt-4 space-y-2 border-t border-navy-100 pt-3">
              {booking.payments.length === 0 ? (
                <p className="text-xs text-navy-400">Aucun paiement enregistré.</p>
              ) : (
                booking.payments.map((payment) => (
                  <div key={payment.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-navy-500">
                      <CreditCard className="size-3.5" aria-hidden />
                      {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method} ·{" "}
                      {PAYMENT_PROVIDER_LABELS[payment.provider] ?? payment.provider}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-semibold text-navy-800">{formatMoney(payment.amount, payment.currency)}</span>
                      <StatusBadge status={payment.status} type="payment" />
                    </span>
                  </div>
                ))
              )}
            </div>
            {simulated ? <DemoNotice className="mt-4" /> : null}
          </section>

          <section className="surface p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <QrCode className="size-4 text-pitch-600" aria-hidden /> Votre référence
            </h2>
            <p className="mt-2 rounded-xl border-2 border-dashed border-navy-200 bg-navy-50 px-3 py-4 text-center font-mono text-lg font-bold tracking-[0.18em] text-navy-900">
              {booking.reference}
            </p>
            <p className="mt-2 text-center text-[11px] text-navy-400">
              Présentez cette référence à l&apos;accueil de l&apos;établissement.
            </p>
            <div className="mt-4 grid gap-2">
              <Button asChild variant="outline" size="sm">
                <a href={calendarUrl} target="_blank" rel="noreferrer">
                  <CalendarDays className="size-4" aria-hidden /> Ajouter au calendrier
                </a>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href="/my-bookings">
                  <Download className="size-4" aria-hidden /> Toutes mes réservations
                </Link>
              </Button>
            </div>
          </section>
        </div>
      </div>

      {!booking.review && booking.status !== "CANCELLED" && booking.status !== "EXPIRED" ? (
        <section className="surface mt-6 p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
            <Star className="size-4 text-amber-500" aria-hidden /> Laissez un avis
          </h2>
          <p className="mt-1 text-sm text-navy-500">
            Votre retour aide les autres joueurs. Vous pouvez modifier votre avis à tout moment.
          </p>
          <form action={submitReviewAction} className="mt-4 grid gap-4 sm:grid-cols-[140px_1fr_auto] sm:items-end">
            <input type="hidden" name="bookingId" value={booking.id} />
            <input type="hidden" name="returnTo" value={`/booking/confirmation/${booking.reference}`} />
            <div>
              <Label htmlFor="rating">Note</Label>
              <select
                id="rating"
                name="rating"
                defaultValue="5"
                className="h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm focus:border-pitch-500 focus:outline-none focus:ring-2 focus:ring-pitch-500/20"
              >
                {[5, 4, 3, 2, 1].map((value) => (
                  <option key={value} value={value}>
                    {value} étoile{value > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="review-comment">Commentaire</Label>
              <Input id="review-comment" name="comment" maxLength={1000} placeholder="Ambiance, terrain, accueil…" />
            </div>
            <Button type="submit">Publier</Button>
          </form>
        </section>
      ) : booking.review ? (
        <Alert tone="success" className="mt-6" title="Merci pour votre avis !">
          Vous avez attribué {booking.review.rating}/5 à ce terrain.
        </Alert>
      ) : null}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid gap-1 px-5 py-3 sm:grid-cols-[150px_1fr] sm:gap-4">
      <dt className="text-xs font-semibold uppercase tracking-wide text-navy-400">{label}</dt>
      <dd className="text-navy-700">{value}</dd>
    </div>
  );
}

function MoneyRow({
  label,
  value,
  strong,
  tone,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: "green" | "amber";
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={strong ? "font-bold text-navy-900" : "text-navy-500"}>{label}</span>
      <span
        className={
          strong
            ? "text-base font-extrabold text-navy-900"
            : tone === "green"
              ? "font-semibold text-pitch-700"
              : tone === "amber"
                ? "font-semibold text-amber-700"
                : "font-semibold text-navy-800"
        }
      >
        {value}
      </span>
    </div>
  );
}
