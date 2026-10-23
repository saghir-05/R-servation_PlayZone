import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, AlertTriangle, Lock } from "lucide-react";
import { BookingForm } from "@/components/booking/booking-form";
import { Button } from "@/components/ui/button";
import { loadBookableField } from "@/lib/booking/context";
import { quoteBooking } from "@/lib/booking/context";
import { db } from "@/lib/db";
import { formatDateKey, isDateKey, localDateKey, minutesToTime, timeToMinutes } from "@/lib/dates";
import { isAppError } from "@/lib/errors";
import { requireUser } from "@/lib/guards";

export const metadata: Metadata = {
  title: "Finaliser la réservation",
  robots: { index: false, follow: false },
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ fieldId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ fieldId }, query] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/booking/${fieldId}`);

  const field = await loadBookableField(db, fieldId);
  if (!field) notFound();

  const timezone = field.facility.timezone;
  const date = isDateKey(single(query.date)) ? single(query.date)! : localDateKey(new Date(), timezone);
  const start = single(query.start);
  const durationParam = Number(single(query.duration));
  const duration = Number.isFinite(durationParam)
    ? Math.min(Math.max(durationParam, field.minDurationMinutes), field.maxDurationMinutes)
    : field.minDurationMinutes;

  if (!start || !/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) {
    redirect(`/fields/${field.slug}`);
  }

  let quote;
  try {
    quote = await quoteBooking({
      fieldId,
      dateKey: date,
      startMinute: timeToMinutes(start),
      durationMinutes: duration,
      userId: user.id,
    });
  } catch (error) {
    return (
      <div className="container-page max-w-2xl py-16">
        <div className="surface p-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-amber-50 text-amber-600">
            <AlertTriangle className="size-6" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold text-navy-900">Ce créneau n&apos;est plus disponible</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-navy-500">
            {isAppError(error)
              ? error.message
              : "Le créneau a peut-être été réservé entre-temps. Choisissez un autre horaire."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href={`/fields/${field.slug}`}>Choisir un autre créneau</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/fields">Voir tous les terrains</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const dateLabel = formatDateKey(date, "fr");
  const startLabel = minutesToTime(quote.slot.startMinute);
  const endLabel = minutesToTime(quote.slot.endMinute);

  return (
    <div className="container-page py-8">
      <Link
        href={`/fields/${field.slug}`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-500 hover:text-pitch-700"
      >
        <ArrowLeft className="size-3.5" aria-hidden /> Retour au terrain
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">Dernière étape</p>
          <h1 className="mt-1 text-2xl font-extrabold text-navy-900 sm:text-3xl">Finalisez votre réservation</h1>
          <p className="mt-1.5 text-sm text-navy-500">
            {field.facility.name} · {field.facility.city} · {dateLabel} · {startLabel}–{endLabel}
          </p>
        </div>
        <p className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-navy-500">
          <Lock className="size-3.5 text-pitch-600" aria-hidden /> Paiement protégé
        </p>
      </div>

      <div className="mt-7">
        <BookingForm
          fieldId={field.id}
          date={date}
          start={start}
          duration={duration}
          field={{
            name: field.name,
            facilityName: field.facility.name,
            city: field.facility.city,
            address: field.facility.address,
            coverImage: field.images[0]?.url ?? field.facility.coverImage,
            sport: field.sport.name,
            timezone,
          }}
          user={{ name: user.name, email: user.email, phone: user.phone }}
          initial={{
            subtotalCents: quote.subtotalCents,
            discountCents: quote.discountCents,
            totalCents: quote.totalCents,
            currency: quote.currency,
            startLabel,
            endLabel,
            dateLabel,
            isPeak: quote.slot.isPeak,
          }}
          policy={{
            depositPercent: field.facility.depositPercent,
            requireDepositOnline: field.facility.requireDepositOnline,
            allowPayAtVenue: field.facility.allowPayAtVenue,
            cancellationHours: field.facility.cancellationHours,
          }}
        />
      </div>
    </div>
  );
}
