import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock3,
  Heart,
  MapPin,
  MapPinned,
  ShieldCheck,
  Star,
  Users,
  X,
} from "lucide-react";
import { toggleFavoriteAction } from "@/actions/customer";
import { BookingWidget } from "@/components/booking/booking-widget";
import { Badge } from "@/components/ui/badge";
import { RatingStars } from "@/components/ui/rating";
import { getFieldBySlug, fieldRating } from "@/lib/catalogue";
import {
  dateKeyRange,
  formatDateKey,
  formatDateTime,
  localDateKey,
  minutesToTime,
} from "@/lib/dates";
import { getCurrentUser } from "@/lib/guards";
import { formatCents } from "@/lib/money";
import { DAY_LABELS, SURFACE_LABELS } from "@/lib/labels";
import { db } from "@/lib/db";
import { toCents } from "@/lib/money";
import { cn } from "@/lib/utils";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const field = await getFieldBySlug(slug);
  if (!field) return { title: "Terrain introuvable" };
  return {
    title: `${field.name} — ${field.facility.name}, ${field.facility.city}`,
    description:
      field.description ??
      `Réservez ${field.name} au ${field.facility.name} à ${field.facility.city}. Tarifs dès ${field.pricingRules[0] ? formatCents(toCents(field.pricingRules[0].pricePerHour as never), field.facility.currency) : "—"} par heure.`,
  };
}

export default async function FieldDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const field = await getFieldBySlug(slug);
  if (!field) notFound();

  const user = await getCurrentUser();
  const [favorite, reviewStats] = await Promise.all([
    user
      ? db.favorite.findUnique({ where: { userId_fieldId: { userId: user.id, fieldId: field.id } } })
      : null,
    fieldRating(field),
  ]);

  const timezone = field.facility.timezone;
  const today = localDateKey(new Date(), timezone);
  const days = dateKeyRange(today, 21).map((key) => ({
    key,
    dayShort: formatDateKey(key, "fr", "EEE").replace(".", ""),
    dayNumber: formatDateKey(key, "fr", "d"),
    monthShort: formatDateKey(key, "fr", "MMM").replace(".", ""),
  }));

  const images = field.images.length > 0 ? field.images : null;
  const mainImage = images?.[0]?.url ?? field.facility.coverImage;
  const secondaryImages = images?.slice(1, 4).map((image) => image.url) ?? [];

  const cheapest = field.pricingRules.reduce<number | null>((min, rule) => {
    const cents = toCents(rule.pricePerHour as never);
    return min === null || cents < min ? cents : min;
  }, null);

  const hoursByDay = new Map(field.facility.openingHours.map((row) => [row.dayOfWeek, row]));

  return (
    <div className="container-page py-6 sm:py-8">
      <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-navy-400">
        <Link href="/fields" className="inline-flex items-center gap-1 font-semibold text-navy-600 hover:text-pitch-700">
          <ArrowLeft className="size-3.5" aria-hidden /> Terrains
        </Link>
        <span>/</span>
        <Link href={`/cities/${field.facility.cityRef?.slug ?? ""}`} className="hover:text-pitch-700">
          {field.facility.city}
        </Link>
        <span>/</span>
        <span className="text-navy-700">{field.name}</span>
      </div>

      {/* Gallery */}
      <div className="grid gap-2.5 lg:grid-cols-[1.65fr_1fr]">
        <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-navy-900">
          {mainImage ? (
            <Image src={mainImage} alt={`${field.name} — ${field.facility.name}`} fill priority sizes="(max-width:1024px) 100vw, 65vw" className="object-cover" />
          ) : (
            <div className="hero-mesh h-full w-full" />
          )}
          <div className="absolute start-4 top-4 flex flex-wrap gap-2">
            <Badge variant="dark">{field.sport.name}</Badge>
            {field.indoor ? <Badge variant="dark">Indoor</Badge> : null}
            {field.facility.isDemo ? <Badge variant="dark">Démonstration</Badge> : null}
          </div>
          {user ? (
            <form action={toggleFavoriteAction} className="absolute end-4 top-4">
              <input type="hidden" name="fieldId" value={field.id} />
              <input type="hidden" name="returnTo" value={`/fields/${field.slug}`} />
              <button
                type="submit"
                aria-label={favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
                className="grid size-10 place-items-center rounded-full border border-white/25 bg-navy-950/45 text-white backdrop-blur transition hover:bg-navy-950/70"
              >
                <Heart className={cn("size-4.5", favorite && "fill-red-500 text-red-500")} aria-hidden />
              </button>
            </form>
          ) : (
            <Link
              href={`/login?callbackUrl=${encodeURIComponent(`/fields/${field.slug}`)}`}
              aria-label="Connectez-vous pour ajouter aux favoris"
              className="absolute end-4 top-4 grid size-10 place-items-center rounded-full border border-white/25 bg-navy-950/45 text-white backdrop-blur transition hover:bg-navy-950/70"
            >
              <Heart className="size-4.5" aria-hidden />
            </Link>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-1">
          {(secondaryImages.length > 0 ? secondaryImages : [mainImage, mainImage, mainImage]).slice(0, 3).map((url, index) =>
            url ? (
              <div key={`${url}-${index}`} className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-navy-100 lg:aspect-auto lg:h-full">
                <Image src={url} alt={`${field.name} — photo ${index + 2}`} fill sizes="30vw" className="object-cover" />
              </div>
            ) : (
              <div key={index} className="hero-mesh aspect-[4/3] rounded-2xl" />
            ),
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_390px] lg:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-navy-500">
                <Link href={`/cities/${field.facility.cityRef?.slug ?? ""}`} className="hover:text-pitch-700">
                  {field.facility.name}
                </Link>
                <span>·</span>
                <span>{field.facility.city}</span>
                <span>·</span>
                <span>{SURFACE_LABELS[field.surface] ?? field.surface}</span>
              </div>
              <h1 className="mt-2 text-3xl font-extrabold text-navy-900 sm:text-4xl">{field.name}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-navy-500">
                <RatingStars rating={reviewStats.rating} count={reviewStats.count} size="md" />
                <span className="inline-flex items-center gap-1.5">
                  <Users className="size-4 text-navy-400" aria-hidden /> {field.capacity} joueurs
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 className="size-4 text-navy-400" aria-hidden /> Créneaux de {field.slotMinutes} min
                </span>
              </div>
            </div>
            <div className="rounded-2xl border border-navy-100 bg-navy-50/70 px-4 py-3 text-end">
              <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">Dès</p>
              <p className="text-xl font-extrabold text-navy-900">
                {cheapest !== null ? formatCents(cheapest, field.facility.currency) : "—"}
                <span className="text-[11px] font-medium text-navy-400"> / h</span>
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-xl border border-navy-100 bg-white px-4 py-3 text-sm text-navy-600">
            <MapPin className="mt-0.5 size-4 shrink-0 text-pitch-600" aria-hidden />
            <div>
              <p className="font-semibold text-navy-800">{field.facility.address}</p>
              <p className="text-xs text-navy-400">
                {field.facility.city}
                {field.facility.region ? ` · ${field.facility.region}` : ""} · Fuseau {timezone}
              </p>
            </div>
          </div>

          {field.description ? (
            <section className="mt-8">
              <h2 className="text-lg font-bold text-navy-900">À propos de ce terrain</h2>
              <p className="mt-2 text-sm leading-relaxed text-navy-600">{field.description}</p>
            </section>
          ) : null}

          {field.facility.amenities.length > 0 ? (
            <section className="mt-8">
              <h2 className="text-lg font-bold text-navy-900">Équipements</h2>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {field.facility.amenities.map((amenity) => (
                  <div key={amenity.id} className="flex items-center gap-2 rounded-xl border border-navy-100 bg-white px-3 py-2.5 text-sm text-navy-700">
                    <span className="grid size-6 place-items-center rounded-full bg-pitch-50 text-pitch-700">
                      <Check className="size-3.5" aria-hidden />
                    </span>
                    {amenity.name}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="mt-8">
            <h2 className="text-lg font-bold text-navy-900">Tarifs</h2>
            <p className="mt-1 text-sm text-navy-500">
              Le prix final est recalculé côté serveur selon la date, l&apos;heure et la durée.
            </p>
            <div className="mt-3 overflow-hidden rounded-xl border border-navy-100">
              <table className="w-full text-sm">
                <thead className="bg-navy-50/70 text-[11px] uppercase tracking-wide text-navy-500">
                  <tr>
                    <th className="px-4 py-2.5 text-start font-semibold">Formule</th>
                    <th className="px-4 py-2.5 text-start font-semibold">Jours</th>
                    <th className="px-4 py-2.5 text-start font-semibold">Horaires</th>
                    <th className="px-4 py-2.5 text-end font-semibold">Prix / h</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {field.pricingRules.map((rule) => (
                    <tr key={rule.id}>
                      <td className="px-4 py-2.5 font-semibold text-navy-800">
                        {rule.label}
                        {rule.isPeak ? <span className="ms-2 rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-700">Pointe</span> : null}
                      </td>
                      <td className="px-4 py-2.5 text-navy-500">
                        {rule.dayOfWeek === null ? "Tous les jours" : DAY_LABELS[rule.dayOfWeek]}
                      </td>
                      <td className="px-4 py-2.5 text-navy-500">
                        {minutesToTime(rule.startMinute)} – {minutesToTime(Math.min(rule.endMinute, 1440))}
                      </td>
                      <td className="px-4 py-2.5 text-end font-bold text-navy-900">
                        {formatCents(toCents(rule.pricePerHour as never), field.facility.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-8 grid gap-6 sm:grid-cols-2">
            <div>
              <h2 className="text-lg font-bold text-navy-900">Horaires d&apos;ouverture</h2>
              <div className="mt-3 divide-y divide-navy-100 rounded-xl border border-navy-100 bg-white">
                {DAY_LABELS.map((label, day) => {
                  const row = hoursByDay.get(day);
                  return (
                    <div key={label} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <span className="text-navy-600">{label}</span>
                      {!row || row.isClosed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-500">
                          <X className="size-3" aria-hidden /> Fermé
                        </span>
                      ) : (
                        <span className="font-semibold text-navy-800">
                          {minutesToTime(row.opensMinute)} – {minutesToTime(row.closesMinute)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 className="text-lg font-bold text-navy-900">Politique de réservation</h2>
              <div className="mt-3 space-y-2.5 rounded-xl border border-navy-100 bg-white p-4 text-sm text-navy-600">
                <Policy icon={<CalendarDays className="size-4" />} label="Annulation gratuite jusqu'à" value={`${field.facility.cancellationHours} h avant`} />
                <Policy icon={<Clock3 className="size-4" />} label="Réservation minimum" value={`${field.facility.minAdvanceMinutes} min à l'avance`} />
                <Policy icon={<ShieldCheck className="size-4" />} label="Acompte en ligne" value={field.facility.depositPercent > 0 ? `${field.facility.depositPercent} %` : "Aucun"} />
                <Policy icon={<MapPinned className="size-4" />} label="Paiement sur place" value={field.facility.allowPayAtVenue ? "Autorisé" : "Non autorisé"} />
                {field.facility.rules ? (
                  <p className="border-t border-navy-100 pt-3 text-xs leading-relaxed text-navy-500">{field.facility.rules}</p>
                ) : null}
              </div>
            </div>
          </section>

          {/* Map */}
          <section className="mt-8">
            <h2 className="text-lg font-bold text-navy-900">Localisation</h2>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${field.facility.name}, ${field.facility.address}, ${field.facility.city}`)}`}
              target="_blank"
              rel="noreferrer"
              className="group relative mt-3 flex h-52 items-center justify-center overflow-hidden rounded-2xl border border-navy-100 bg-navy-50"
            >
              <div className="absolute inset-0 opacity-40 [background-image:linear-gradient(#c6d7e9_1px,transparent_1px),linear-gradient(90deg,#c6d7e9_1px,transparent_1px)] [background-size:32px_32px]" />
              <div className="relative flex flex-col items-center gap-2 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-pitch-500 text-navy-950 shadow-lg transition group-hover:scale-110">
                  <MapPin className="size-6" aria-hidden />
                </span>
                <p className="text-sm font-bold text-navy-800">{field.facility.name}</p>
                <p className="max-w-xs text-xs text-navy-500">{field.facility.address}</p>
                <span className="text-[11px] font-semibold text-pitch-700">Ouvrir dans Google Maps →</span>
              </div>
            </a>
          </section>

          {/* Reviews */}
          <section className="mt-10">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-navy-900">Avis des joueurs</h2>
                <div className="mt-1 flex items-center gap-2 text-sm text-navy-500">
                  <RatingStars rating={reviewStats.rating} count={reviewStats.count} />
                  <span>· {field._count.favorites} favoris</span>
                </div>
              </div>
            </div>
            {field.reviews.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-navy-200 bg-navy-50/40 px-4 py-8 text-center text-sm text-navy-400">
                Aucun avis publié pour le moment. Soyez le premier à jouer ici !
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {field.reviews.map((review) => (
                  <article key={review.id} className="rounded-xl border border-navy-100 bg-white p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-bold text-navy-800">{review.user.name}</p>
                      <RatingStars rating={review.rating} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-navy-400">{formatDateTime(review.createdAt, timezone)}</p>
                    {review.comment ? (
                      <p className="mt-2 text-sm leading-relaxed text-navy-600">{review.comment}</p>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="lg:sticky lg:top-24">
          <BookingWidget
            fieldId={field.id}
            initialDate={today}
            days={days}
            slotMinutes={field.slotMinutes}
            minDurationMinutes={field.minDurationMinutes}
            maxDurationMinutes={field.maxDurationMinutes}
            currency={field.facility.currency}
            depositPercent={field.facility.depositPercent}
            requireDepositOnline={field.facility.requireDepositOnline}
            allowPayAtVenue={field.facility.allowPayAtVenue}
          />
          <div className="mt-3 rounded-xl border border-navy-100 bg-white p-4 text-xs text-navy-500">
            <p className="flex items-center gap-2 font-semibold text-navy-700">
              <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden />
              Réservation instantanée
            </p>
            <p className="mt-1 leading-relaxed">
              Vous recevrez une référence et un e-mail de confirmation. Les paiements sont simulés
              lorsque Stripe n&apos;est pas configuré.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Policy({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 text-pitch-600">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-navy-400">{label}</p>
        <p className="font-semibold text-navy-800">{value}</p>
      </div>
    </div>
  );
}
