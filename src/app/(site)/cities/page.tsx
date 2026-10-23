import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import { getCitiesWithCounts } from "@/lib/catalogue";
import { PageHeader } from "@/components/ui/feedback";

export const metadata: Metadata = {
  title: "Villes",
  description: "Trouvez un terrain de sport dans les principales villes du Maroc : Casablanca, Rabat, Fès, Marrakech et plus.",
};

export default async function CitiesPage() {
  const cities = await getCitiesWithCounts();

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow="Catalogue"
        title="Jouez partout au Maroc"
        description="Sélectionnez une ville pour découvrir les terrains disponibles et réserver votre prochain match."
      />

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {cities.map((city, index) => (
          <Link
            key={city.id}
            href={`/cities/${city.slug}`}
            className="group relative flex min-h-52 flex-col justify-end overflow-hidden rounded-2xl bg-navy-900 p-5 text-white"
          >
            {city.imageUrl ? (
              <Image
                src={city.imageUrl}
                alt={city.name}
                fill
                priority={index < 3}
                sizes="(max-width:768px) 100vw, 33vw"
                className="object-cover opacity-60 transition duration-700 group-hover:scale-105 group-hover:opacity-75"
              />
            ) : (
              <div className="hero-mesh absolute inset-0" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/30 to-transparent" />
            <div className="relative">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                <MapPin className="size-3.5" aria-hidden /> {city.region ?? "Maroc"}
              </p>
              <div className="mt-1 flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold">{city.name}</h2>
                  <p className="text-xs text-white/65">
                    {city._count.facilities} établissement{city._count.facilities > 1 ? "s" : ""}
                  </p>
                </div>
                <span className="grid size-9 place-items-center rounded-full bg-white/15 backdrop-blur transition group-hover:bg-pitch-500 group-hover:text-navy-950">
                  <ArrowUpRight className="size-4" aria-hidden />
                </span>
              </div>
            </div>
            {city.isPopular ? (
              <span className="absolute end-4 top-4 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide backdrop-blur">
                Populaire
              </span>
            ) : null}
          </Link>
        ))}
      </div>
    </div>
  );
}
