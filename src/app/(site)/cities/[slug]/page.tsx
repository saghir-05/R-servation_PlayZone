import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, MapPin } from "lucide-react";
import { FieldCard } from "@/components/catalogue/field-card";
import { SearchBar } from "@/components/catalogue/search-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { db } from "@/lib/db";
import { fieldCardInclude } from "@/lib/catalogue";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const city = await db.city.findUnique({ where: { slug } });
  if (!city) return { title: "Ville introuvable" };
  return {
    title: `Terrains de sport à ${city.name}`,
    description: `Réservez un terrain de football, futsal, padel ou tennis à ${city.name}. Disponibilités en temps réel et confirmation immédiate.`,
  };
}

export default async function CityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const city = await db.city.findUnique({
    where: { slug },
    include: {
      facilities: {
        where: { status: "PUBLISHED" },
        include: {
          cityRef: { select: { name: true, slug: true } },
          fields: { where: { status: "PUBLISHED" }, include: fieldCardInclude },
        },
        orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
      },
    },
  });

  if (!city) notFound();

  const [sports, cities] = await Promise.all([
    db.sport.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.city.findMany({ orderBy: [{ isPopular: "desc" }, { name: "asc" }], take: 8 }),
  ]);

  const fields = city.facilities.flatMap((facility) =>
    facility.fields.map((field) => ({ field: { ...field, facility } })),
  );

  return (
    <>
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div className="absolute inset-0">
          {city.imageUrl ? (
            <Image src={city.imageUrl} alt={city.name} fill priority sizes="100vw" className="object-cover opacity-45" />
          ) : null}
          <div className="hero-mesh absolute inset-0 opacity-80" />
          <div className="pitch-lines absolute inset-0 opacity-30" />
        </div>
        <div className="container-page relative z-10 py-12 sm:py-16">
          <Link href="/fields" className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/70 hover:text-white">
            <ArrowLeft className="size-3.5" aria-hidden /> Tous les terrains
          </Link>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Badge variant="dark">{city.region ?? "Maroc"}</Badge>
            <Badge variant="dark">{fields.length} terrains</Badge>
            <Badge variant="dark">{city.facilities.length} établissements</Badge>
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl">
            Terrains de sport à {city.name}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/75 sm:text-base">
            Comparez les complexes sportifs de {city.name}, consultez les tarifs en temps réel et réservez
            votre créneau en quelques secondes.
          </p>
          <div className="mt-7 max-w-4xl">
            <SearchBar
              cities={cities.map((row) => ({ value: row.slug, label: row.name }))}
              sports={sports.map((row) => ({ value: row.slug, label: row.name }))}
              defaults={{ city: city.slug }}
              compact
            />
          </div>
        </div>
      </section>

      <section className="container-page py-10">
        {city.facilities.length > 0 ? (
          <div className="mb-8 flex flex-wrap gap-2">
            {city.facilities.map((facility) => (
              <a
                key={facility.id}
                href={`#facility-${facility.id}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-600 hover:border-pitch-300 hover:text-pitch-800"
              >
                <Building2 className="size-3.5" aria-hidden />
                {facility.name}
              </a>
            ))}
          </div>
        ) : null}

        {fields.length === 0 ? (
          <EmptyState
            title={`Aucun terrain publié à ${city.name} pour le moment`}
            description="Explorez les autres villes ou revenez bientôt : de nouveaux établissements arrivent régulièrement."
            action={
              <Button asChild variant="outline">
                <Link href="/fields">Voir tous les terrains</Link>
              </Button>
            }
            icon={<MapPin className="size-8" aria-hidden />}
          />
        ) : (
          <div className="space-y-10">
            {city.facilities
              .filter((facility) => facility.fields.length > 0)
              .map((facility) => (
                <div key={facility.id} id={`facility-${facility.id}`} className="scroll-mt-24">
                  <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-extrabold text-navy-900">{facility.name}</h2>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-navy-500">
                        <MapPin className="size-3.5 text-pitch-600" aria-hidden />
                        {facility.address}
                      </p>
                    </div>
                    <Badge variant="outline">{facility.fields.length} terrain{facility.fields.length > 1 ? "s" : ""}</Badge>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {facility.fields.map((field) => (
                      <FieldCard key={field.id} field={{ ...field, facility }} />
                    ))}
                  </div>
                </div>
              ))}
          </div>
        )}

        <div className="mt-12 rounded-2xl border border-navy-100 bg-navy-50/50 p-6">
          <h2 className="text-sm font-bold text-navy-900">Explorer d&apos;autres villes</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {cities
              .filter((row) => row.slug !== city.slug)
              .map((row) => (
                <Link
                  key={row.id}
                  href={`/cities/${row.slug}`}
                  className="rounded-full border border-navy-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-600 hover:border-navy-300 hover:text-navy-900"
                >
                  {row.name}
                </Link>
              ))}
            <Link href="/fields" className="rounded-full bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white">
              Toutes les villes
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
