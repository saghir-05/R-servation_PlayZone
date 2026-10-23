import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  CreditCard,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Zap,
} from "lucide-react";
import { FieldCard } from "@/components/catalogue/field-card";
import { SearchBar } from "@/components/catalogue/search-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DemoNotice } from "@/components/ui/feedback";
import { getActiveSports, getCitiesWithCounts, searchFields } from "@/lib/catalogue";
import { db } from "@/lib/db";
import { getLocale } from "@/lib/locale";
import { getDictionary } from "@/lib/i18n";

export const metadata = {
  title: "Réservez votre terrain de sport au Maroc",
  description:
    "Football, futsal, padel, tennis : comparez et réservez les meilleurs terrains au Maroc. Disponibilités en temps réel et confirmation immédiate.",
};

const HERO_IMAGES = [
  "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=900&q=80",
];

const SPORT_ICONS: Record<string, string> = {
  football: "⚽",
  futsal: "🥅",
  padel: "🎾",
  tennis: "🎾",
  basketball: "🏀",
};

export default async function HomePage() {
  const [locale, cities, sports, featured, fieldCount, facilityCount, bookingCount] = await Promise.all([
    getLocale(),
    getCitiesWithCounts(),
    getActiveSports(),
    searchFields({ pageSize: 6 }),
    db.field.count({ where: { status: "PUBLISHED" } }),
    db.facility.count({ where: { status: "PUBLISHED" } }),
    db.booking.count({ where: { status: { in: ["CONFIRMED", "COMPLETED"] } } }),
  ]);

  const t = getDictionary(locale);
  const cityOptions = cities.map((city) => ({ value: city.slug, label: city.name }));
  const sportOptions = sports.map((sport) => ({ value: sport.slug, label: sport.name }));

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden hero-mesh">
        <div className="pitch-lines absolute inset-0 opacity-70" />
        <div className="absolute -end-24 top-16 size-72 rounded-full bg-pitch-500/20 blur-3xl" />
        <div className="container-page relative z-10 grid gap-12 pb-16 pt-14 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:pb-24 lg:pt-20">
          <div className="animate-rise">
            <Badge variant="dark" className="mb-5 border-pitch-400/30 bg-pitch-400/10 text-pitch-300">
              <Sparkles className="size-3.5" aria-hidden />
              {t.hero.eyebrow}
            </Badge>
            <h1 className="max-w-2xl text-4xl font-extrabold leading-[1.03] tracking-tight text-white sm:text-5xl lg:text-[3.6rem]">
              Trouvez le terrain parfait.{" "}
              <span className="relative inline-block text-pitch-400">
                Jouez aujourd&apos;hui.
                <svg
                  className="absolute -bottom-1 start-0 w-full text-pitch-500/60"
                  viewBox="0 0 200 8"
                  fill="none"
                  aria-hidden
                >
                  <path d="M2 6c40-4 100-5 196-2" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-navy-200 sm:text-lg">
              {t.hero.subtitle}
            </p>

            <div className="mt-8">
              <SearchBar cities={cityOptions} sports={sportOptions} tone="dark" />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-medium text-white/60">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-pitch-400" aria-hidden /> Confirmation immédiate
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-pitch-400" aria-hidden /> Terrains vérifiés
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CreditCard className="size-4 text-pitch-400" aria-hidden /> Paiement sécurisé
              </span>
            </div>
          </div>

          <div className="relative mx-auto hidden w-full max-w-lg lg:block">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-white/15 shadow-2xl">
              <Image
                src={HERO_IMAGES[0]}
                alt="Terrain de football synthétique éclairé en soirée"
                fill
                priority
                sizes="(max-width: 1024px) 0px, 480px"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/80 via-transparent to-navy-950/10" />
            </div>

            <div className="absolute -start-10 top-12 w-44 overflow-hidden rounded-2xl border border-white/20 shadow-xl">
              <div className="relative aspect-[4/3]">
                <Image
                  src={HERO_IMAGES[1]}
                  alt="Court de padel panoramique"
                  fill
                  sizes="176px"
                  className="object-cover"
                />
              </div>
            </div>

            <div className="absolute -start-8 bottom-10 flex items-center gap-3 rounded-2xl border border-white/20 bg-white/95 p-3.5 pe-5 shadow-xl backdrop-blur">
              <span className="grid size-11 place-items-center rounded-xl bg-pitch-500 text-navy-950">
                <Trophy className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-extrabold text-navy-900">{bookingCount} matchs réservés</p>
                <p className="text-[11px] text-navy-500">via PlayZone en démonstration</p>
              </div>
            </div>

            <div className="absolute -end-3 bottom-32 flex items-center gap-2 rounded-full border border-white/20 bg-navy-900/90 px-3.5 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur">
              <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden />
              4.8 · +120 avis
            </div>
          </div>
        </div>

        <div className="relative z-10 border-t border-white/10">
          <div className="container-page grid grid-cols-2 gap-6 py-6 sm:grid-cols-4">
            <HeroStat value={fieldCount} label="terrains disponibles" />
            <HeroStat value={facilityCount} label="établissements partenaires" />
            <HeroStat value={cities.length} label="villes couvertes" />
            <HeroStat value="24/7" label="réservation en ligne" />
          </div>
        </div>
      </section>

      {/* Sports */}
      <section className="container-page pt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">Tous les sports</p>
            <h2 className="mt-1.5 text-2xl font-extrabold text-navy-900 sm:text-3xl">
              Quel sport aujourd&apos;hui ?
            </h2>
          </div>
          <Link href="/fields" className="text-sm font-semibold text-navy-600 hover:text-pitch-700">
            Voir tous les terrains →
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {sports.map((sport) => (
            <Link
              key={sport.id}
              href={`/fields?sport=${sport.slug}`}
              className="surface group flex items-center gap-3 p-4 transition hover:-translate-y-0.5 hover:border-pitch-200 hover:bg-pitch-50/40"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-navy-50 text-xl transition group-hover:bg-white">
                {SPORT_ICONS[sport.slug] ?? "🏟️"}
              </span>
              <div>
                <p className="text-sm font-bold text-navy-900">{sport.name}</p>
                <p className="text-[11px] text-navy-400">{sport._count.fields} terrains</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured fields */}
      <section className="container-page pt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">Sélection PlayZone</p>
            <h2 className="mt-1.5 text-2xl font-extrabold text-navy-900 sm:text-3xl">
              Les terrains les plus demandés
            </h2>
            <p className="mt-1.5 text-sm text-navy-500">
              Des adresses vérifiées, des photos réelles et des disponibilités à jour.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/fields">
              Tout explorer <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>

        <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featured.items.map(({ field }) => (
            <FieldCard key={field.id} field={field} />
          ))}
        </div>
        <DemoNotice className="mt-6" />
      </section>

      {/* Why */}
      <section id="how" className="container-page pt-20">
        <div className="rounded-[2rem] border border-navy-100 bg-gradient-to-b from-navy-50 to-white p-6 sm:p-10">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">Simple, rapide, fiable</p>
            <h2 className="mt-2 text-2xl font-extrabold text-navy-900 sm:text-3xl">
              Trois étapes, et vous êtes sur le terrain
            </h2>
          </div>
          <div className="mt-9 grid gap-6 md:grid-cols-3">
            <Step
              number="01"
              icon={<MapPin className="size-5" />}
              title="Choisissez votre terrain"
              body="Filtrez par ville, sport, prix et équipements. Comparez les photos, les avis et les tarifs en un coup d'œil."
            />
            <Step
              number="02"
              icon={<Clock3 className="size-5" />}
              title="Sélectionnez un créneau"
              body="Les disponibilités sont calculées en temps réel. Réservez à l'heure, avec la durée de votre choix."
            />
            <Step
              number="03"
              icon={<CalendarCheck className="size-5" />}
              title="Confirmez et jouez"
              body="Paiement en ligne ou sur place selon l'établissement. Vous recevez votre référence immédiatement."
            />
          </div>
        </div>
      </section>

      {/* Cities */}
      <section id="cities" className="container-page pt-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">Près de chez vous</p>
            <h2 className="mt-1.5 text-2xl font-extrabold text-navy-900 sm:text-3xl">Explorez par ville</h2>
          </div>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cities.map((city) => (
            <Link
              key={city.id}
              href={`/cities/${city.slug}`}
              className="group relative aspect-[4/3] overflow-hidden rounded-2xl bg-navy-900"
            >
              {city.imageUrl ? (
                <Image
                  src={city.imageUrl}
                  alt={city.name}
                  fill
                  sizes="(max-width: 768px) 100vw, 25vw"
                  className="object-cover opacity-80 transition duration-700 group-hover:scale-105 group-hover:opacity-100"
                />
              ) : null}
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/20 to-transparent" />
              <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-2">
                <div>
                  <p className="text-lg font-extrabold text-white">{city.name}</p>
                  <p className="text-[11px] font-medium text-white/60">{city._count.facilities} établissements</p>
                </div>
                <span className="grid size-9 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition group-hover:bg-pitch-500 group-hover:text-navy-950">
                  <ArrowRight className="size-4" aria-hidden />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Owner CTA */}
      <section className="container-page pt-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-navy-950 p-8 sm:p-12">
          <div className="absolute inset-0 hero-mesh opacity-80" />
          <div className="pitch-lines absolute inset-0 opacity-40" />
          <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <Badge variant="dark" className="border-pitch-400/30 bg-pitch-400/10 text-pitch-300">
                <Zap className="size-3.5" aria-hidden /> Pour les gérants
              </Badge>
              <h2 className="mt-4 text-3xl font-extrabold leading-tight text-white sm:text-4xl">
                Remplissez vos créneaux,{" "}
                <span className="text-pitch-400">pilotez votre établissement.</span>
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-navy-200 sm:text-base">
                Un tableau de bord complet : calendrier, tarifs heures creuses / pointe, réservations
                manuelles, encaissements, remboursements et rapports. Sans commission cachée.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href="/register?accountType=owner">
                    Devenir partenaire <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </Button>
                <Button asChild variant="white" size="lg">
                  <Link href="/owner">Découvrir l&apos;espace gérant</Link>
                </Button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ["Calendrier", "Vue semaine et jour, par terrain"],
                ["Tarifs", "Heures creuses, pointe, week-end"],
                ["Paiements", "En ligne, espèces, virement"],
                ["Rapports", "Revenus, occupation, commissions"],
              ].map(([title, body]) => (
                <div key={title} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">
                  <p className="text-sm font-bold text-white">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-white/50">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function HeroStat({ value, label }: { value: string | number; label: string }) {
  return (
    <div>
      <p className="text-2xl font-extrabold tracking-tight text-white">{value}</p>
      <p className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.12em] text-white/45">{label}</p>
    </div>
  );
}

function Step({
  number,
  icon,
  title,
  body,
}: {
  number: string;
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="relative rounded-2xl border border-navy-100 bg-white p-6 shadow-[var(--shadow-card)]">
      <span className="absolute end-5 top-4 text-4xl font-extrabold text-navy-100">{number}</span>
      <span className="grid size-11 place-items-center rounded-xl bg-pitch-50 text-pitch-700">{icon}</span>
      <h3 className="mt-4 text-base font-bold text-navy-900">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-navy-500">{body}</p>
    </div>
  );
}
