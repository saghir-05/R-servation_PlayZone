import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Clock3, MapPin, MessageSquarePlus, ReceiptText, Star } from "lucide-react";
import { cancelBookingAction, submitReviewAction } from "@/actions/customer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatusBadge } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/form-controls";
import { db } from "@/lib/db";
import { formatDateTime, formatInstant, formatInstantTime } from "@/lib/dates";
import { requireUser } from "@/lib/guards";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Mes réservations",
  description: "Retrouvez vos réservations PlayZone, vos paiements et laissez un avis après votre match.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const FILTERS = [
  { key: "upcoming", label: "À venir" },
  { key: "past", label: "Passées" },
  { key: "cancelled", label: "Annulées" },
  { key: "all", label: "Toutes" },
] as const;

export default async function MyBookingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireUser("/my-bookings"), searchParams]);
  const filter = single(params.status) ?? "upcoming";
  const error = single(params.error);
  const success = single(params.success);
  const now = new Date();

  const where =
    filter === "cancelled"
      ? { customerId: user.id, status: "CANCELLED" as const }
      : filter === "past"
        ? { customerId: user.id, OR: [{ endsAt: { lt: now } }, { status: "COMPLETED" as const }] }
        : filter === "all"
          ? { customerId: user.id }
          : {
              customerId: user.id,
              endsAt: { gte: now },
              status: { in: ["PENDING" as const, "CONFIRMED" as const] },
            };

  const bookings = await db.booking.findMany({
    where,
    include: {
      field: {
        include: {
          sport: true,
          images: { orderBy: { sortOrder: "asc" }, take: 1 },
          facility: { include: { cityRef: { select: { name: true, slug: true } } } },
        },
      },
      payments: { orderBy: { createdAt: "desc" } },
      review: true,
    },
    orderBy: { startsAt: filter === "past" || filter === "cancelled" ? "desc" : "asc" },
    take: 60,
  });

  const counts = await db.booking.groupBy({
    by: ["status"],
    where: { customerId: user.id },
    _count: { _all: true },
  });

  return (
    <div className="container-page py-8 sm:py-10">
      <PageHeader
        eyebrow="Espace joueur"
        title="Mes réservations"
        description="Tous vos matchs, paiements et avis au même endroit."
        actions={
          <Button asChild variant="outline">
            <Link href="/fields">Trouver un terrain</Link>
          </Button>
        }
      />

      {error ? <Alert tone="error" className="mt-5">{error}</Alert> : null}
      {success ? <Alert tone="success" className="mt-5">{success}</Alert> : null}

      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <Link
            key={item.key}
            href={`/my-bookings?status=${item.key}`}
            className={cn(
              "rounded-full px-4 py-2 text-xs font-semibold transition",
              filter === item.key
                ? "bg-navy-900 text-white"
                : "border border-navy-200 bg-white text-navy-600 hover:border-navy-300",
            )}
          >
            {item.label}
          </Link>
        ))}
        <span className="ms-auto self-center text-xs text-navy-400">
          {counts.reduce((total, row) => total + row._count._all, 0)} réservations au total
        </span>
      </div>

      <div className="mt-6 space-y-4">
        {bookings.length === 0 ? (
          <EmptyState
            title={filter === "upcoming" ? "Aucun match prévu" : "Aucune réservation dans cette catégorie"}
            description="Explorez les terrains disponibles près de chez vous et réservez votre prochain créneau."
            action={
              <Button asChild>
                <Link href="/fields">Découvrir les terrains</Link>
              </Button>
            }
            icon={<CalendarDays className="size-8" aria-hidden />}
          />
        ) : (
          bookings.map((booking) => {
            const cover = booking.field.images[0]?.url ?? booking.field.facility.coverImage;
            const timezone = booking.field.facility.timezone;
            const isUpcoming = booking.endsAt >= now && ["PENDING", "CONFIRMED"].includes(booking.status);
            const canReview =
              !booking.review &&
              (booking.status === "COMPLETED" || (booking.status === "CONFIRMED" && booking.endsAt < now));

            return (
              <Card key={booking.id} className="overflow-hidden">
                <div className="grid sm:grid-cols-[190px_1fr]">
                  <div className="relative min-h-36 bg-navy-100 sm:min-h-full">
                    {cover ? (
                      <Image
                        src={cover}
                        alt={booking.field.name}
                        fill
                        sizes="(max-width:640px) 100vw, 190px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="hero-mesh h-full min-h-36" />
                    )}
                  </div>

                  <div className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={booking.status} />
                          <Badge variant="outline">{booking.reference}</Badge>
                          {booking.source === "MANUAL" ? <Badge variant="neutral">Sur place</Badge> : null}
                        </div>
                        <h2 className="mt-2 text-lg font-bold text-navy-900">
                          {booking.field.name}
                          <span className="text-sm font-medium text-navy-400"> · {booking.field.sport.name}</span>
                        </h2>
                        <p className="text-xs text-navy-500">
                          {booking.field.facility.name} · {booking.field.facility.city}
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="text-lg font-extrabold text-navy-900">{formatCents(Math.round(Number(booking.total) * 100), booking.currency)}</p>
                        <p className="text-[11px] text-navy-400">
                          {Number(booking.amountDue) > 0
                            ? `Reste ${formatCents(Math.round(Number(booking.amountDue) * 100), booking.currency)}`
                            : "Soldé"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-navy-500">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="size-3.5 text-navy-400" aria-hidden />
                        {formatInstant(booking.startsAt, timezone, "fr", "EEEE d MMMM yyyy")}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 className="size-3.5 text-navy-400" aria-hidden />
                        {formatInstantTime(booking.startsAt, timezone)} – {formatInstantTime(booking.endsAt, timezone)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="size-3.5 text-navy-400" aria-hidden />
                        {booking.field.facility.address}
                      </span>
                    </div>

                    {booking.status === "PENDING" && booking.holdExpiresAt ? (
                      <Alert tone="warning" className="mt-3">
                        Créneau bloqué jusqu&apos;à {formatInstantTime(booking.holdExpiresAt, timezone)}. Finalisez le
                        paiement pour confirmer.
                      </Alert>
                    ) : null}

                    {booking.cancellationReason ? (
                      <p className="mt-3 text-xs text-navy-400">Motif : {booking.cancellationReason}</p>
                    ) : null}

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-navy-100 pt-3">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/fields/${booking.field.slug}`}>Voir le terrain</Link>
                      </Button>
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/booking/confirmation/${booking.reference}`}>
                          <ReceiptText aria-hidden /> Détails &amp; reçu
                        </Link>
                      </Button>

                      {isUpcoming ? (
                        <details className="relative">
                          <summary className="inline-flex h-9 cursor-pointer list-none items-center rounded-full px-4 text-xs font-semibold text-red-600 hover:bg-red-50">
                            Annuler
                          </summary>
                          <form
                            action={cancelBookingAction}
                            className="absolute end-0 z-20 mt-1 w-72 space-y-2 rounded-2xl border border-navy-100 bg-white p-3 shadow-[var(--shadow-lift)]"
                          >
                            <input type="hidden" name="bookingId" value={booking.id} />
                            <input type="hidden" name="returnTo" value={`/my-bookings?status=${filter}`} />
                            <p className="text-xs font-semibold text-navy-700">
                              Annulation gratuite jusqu&apos;à {booking.field.facility.cancellationHours} h avant.
                            </p>
                            <Textarea
                              name="reason"
                              rows={2}
                              placeholder="Motif (optionnel)"
                              className="min-h-16 text-xs"
                            />
                            <SubmitButton size="sm" variant="danger" className="w-full" pendingLabel="Annulation…">
                              Confirmer l&apos;annulation
                            </SubmitButton>
                          </form>
                        </details>
                      ) : null}

                      {canReview ? (
                        <details className="w-full">
                          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full bg-pitch-50 px-3.5 py-2 text-xs font-semibold text-pitch-800 hover:bg-pitch-100">
                            <MessageSquarePlus className="size-3.5" aria-hidden /> Laisser un avis
                          </summary>
                          <form action={submitReviewAction} className="mt-3 space-y-3 rounded-xl border border-navy-100 bg-navy-50/40 p-3">
                            <input type="hidden" name="bookingId" value={booking.id} />
                            <input type="hidden" name="returnTo" value={`/my-bookings?status=${filter}`} />
                            <div>
                              <label htmlFor={`rating-${booking.id}`} className="mb-1 block text-xs font-semibold text-navy-700">
                                Note
                              </label>
                              <select
                                id={`rating-${booking.id}`}
                                name="rating"
                                required
                                defaultValue="5"
                                className="h-10 rounded-xl border border-navy-200 bg-white px-3 text-sm"
                              >
                                {[5, 4, 3, 2, 1].map((value) => (
                                  <option key={value} value={value}>
                                    {value} étoile{value > 1 ? "s" : ""}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <Textarea name="comment" rows={2} placeholder="Votre expérience (optionnel)" className="min-h-16" />
                            <SubmitButton size="sm" pendingLabel="Envoi…">
                              <Star aria-hidden /> Publier mon avis
                            </SubmitButton>
                          </form>
                        </details>
                      ) : null}

                      {booking.review ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                          <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden />
                          Avis publié · {booking.review.rating}/5
                        </span>
                      ) : null}
                    </div>

                    {booking.payments.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-navy-400">
                        {booking.payments.map((payment) => (
                          <span key={payment.id} className="rounded-full border border-navy-100 px-2.5 py-1">
                            {payment.method} · {formatCents(Math.round(Number(payment.amount) * 100), payment.currency)} ·{" "}
                            {payment.status} {payment.paidAt ? `(${formatDateTime(payment.paidAt, timezone)})` : ""}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
