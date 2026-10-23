import type { Metadata } from "next";
import Link from "next/link";
import { SlidersHorizontal, X } from "lucide-react";
import { FieldCard } from "@/components/catalogue/field-card";
import { SearchBar } from "@/components/catalogue/search-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { getActiveSports, getCitiesWithCounts, searchFields } from "@/lib/catalogue";
import { db } from "@/lib/db";
import { isDateKey } from "@/lib/dates";

export const metadata: Metadata = {
  title: "Tous les terrains de sport",
  description:
    "Comparez les terrains de football, futsal, padel, tennis et basketball disponibles au Maroc. Filtrez par ville, sport, prix et équipements.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function FieldsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;

  const q = single(params.q)?.trim();
  const city = single(params.city);
  const sport = single(params.sport);
  const date = single(params.date);
  const sort = single(params.sort);
  const minPrice = Number(single(params.minPrice)) || undefined;
  const maxPrice = Number(single(params.maxPrice)) || undefined;
  const amenities = Array.isArray(params.amenities)
    ? params.amenities
    : params.amenities
      ? [params.amenities]
      : [];
  const page = Math.max(Number(single(params.page)) || 1, 1);

  const [cities, sports, amenityList, results] = await Promise.all([
    getCitiesWithCounts(),
    getActiveSports(),
    db.amenity.findMany({ orderBy: { name: "asc" } }),
    searchFields({
      q,
      city,
      sport,
      date: date && isDateKey(date) ? date : undefined,
      minPrice,
      maxPrice,
      amenities,
      sort,
      page,
      pageSize: 12,
    }),
  ]);

  const cityOptions = cities.map((row) => ({ value: row.slug, label: row.name }));
  const sportOptions = sports.map((row) => ({ value: row.slug, label: row.name }));
  const activeCity = cities.find((row) => row.slug === city);
  const activeSport = sports.find((row) => row.slug === sport);

  const activeFilters = [
    activeCity ? { label: activeCity.name, key: "city" } : null,
    activeSport ? { label: activeSport.name, key: "sport" } : null,
    q ? { label: `« ${q} »`, key: "q" } : null,
    date ? { label: date, key: "date" } : null,
    minPrice ? { label: `≥ ${minPrice} MAD`, key: "minPrice" } : null,
    maxPrice ? { label: `≤ ${maxPrice} MAD`, key: "maxPrice" } : null,
    ...amenities.map((slug) => ({ label: amenityList.find((a) => a.slug === slug)?.name ?? slug, key: "amenities", value: slug })),
  ].filter(Boolean) as Array<{ label: string; key: string; value?: string }>;

  const paginationParams = (targetPage: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "page") continue;
      if (Array.isArray(value)) value.forEach((item) => search.append(key, item));
      else if (value) search.set(key, value);
    }
    search.set("page", String(targetPage));
    return `/fields?${search.toString()}`;
  };

  return (
    <>
      <section className="border-b border-navy-100 bg-navy-50/50">
        <div className="container-page py-9 sm:py-12">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">Catalogue</p>
          <h1 className="mt-2 text-3xl font-extrabold text-navy-900 sm:text-4xl">
            {activeSport ? `${activeSport.name} à ${activeCity?.name ?? "travers le Maroc"}` : "Tous les terrains"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-navy-500">
            {results.total} terrain{results.total > 1 ? "s" : ""} disponible{results.total > 1 ? "s" : ""}.
            Les tarifs sont calculés en temps réel selon l&apos;heure et le jour.
          </p>
          <div className="mt-6">
            <SearchBar
              cities={cityOptions}
              sports={sportOptions}
              defaults={{ city, sport, date: date ?? undefined, q }}
              compact
            />
          </div>
        </div>
      </section>

      <section className="container-page py-10">
        <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
          <aside>
            <form action="/fields" method="get" className="surface sticky top-24 space-y-5 p-5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="size-4 text-navy-400" aria-hidden />
                <h2 className="text-sm font-bold text-navy-900">Filtres</h2>
              </div>
              <input type="hidden" name="q" value={q ?? ""} />
              <input type="hidden" name="date" value={date ?? ""} />

              <div>
                <Label htmlFor="filter-city">Ville</Label>
                <Select id="filter-city" name="city" defaultValue={city ?? ""}>
                  <option value="">Toutes les villes</option>
                  {cities.map((row) => (
                    <option key={row.id} value={row.slug}>
                      {row.name} ({row._count.facilities})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="filter-sport">Sport</Label>
                <Select id="filter-sport" name="sport" defaultValue={sport ?? ""}>
                  <option value="">Tous les sports</option>
                  {sports.map((row) => (
                    <option key={row.id} value={row.slug}>
                      {row.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label>Prix par heure (MAD)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    name="minPrice"
                    min={0}
                    max={100000}
                    placeholder="Min"
                    defaultValue={minPrice ?? ""}
                    aria-label="Prix minimum"
                  />
                  <span className="text-navy-300">—</span>
                  <Input
                    type="number"
                    name="maxPrice"
                    min={0}
                    max={100000}
                    placeholder="Max"
                    defaultValue={maxPrice ?? ""}
                    aria-label="Prix maximum"
                  />
                </div>
              </div>

              <div>
                <Label>Équipements</Label>
                <div className="max-h-52 space-y-2 overflow-auto pe-1 scrollbar-thin">
                  {amenityList.map((amenity) => (
                    <label key={amenity.id} className="flex cursor-pointer items-center gap-2 text-sm text-navy-600">
                      <input
                        type="checkbox"
                        name="amenities"
                        value={amenity.slug}
                        defaultChecked={amenities.includes(amenity.slug)}
                        className="size-4 rounded border-navy-300 accent-pitch-600"
                      />
                      {amenity.name}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <Label htmlFor="filter-sort">Trier par</Label>
                <Select id="filter-sort" name="sort" defaultValue={sort ?? "recommended"}>
                  <option value="recommended">Recommandés</option>
                  <option value="price_asc">Prix croissant</option>
                  <option value="price_desc">Prix décroissant</option>
                  <option value="rating">Mieux notés</option>
                </Select>
              </div>

              <div className="flex items-center gap-2 border-t border-navy-100 pt-4">
                <Button type="submit" size="sm" className="flex-1">
                  Appliquer
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/fields">Réinitialiser</Link>
                </Button>
              </div>
            </form>
          </aside>

          <div>
            {activeFilters.length > 0 ? (
              <div className="mb-5 flex flex-wrap items-center gap-2">
                {activeFilters.map((filter) => {
                  const search = new URLSearchParams();
                  for (const [key, value] of Object.entries(params)) {
                    if (key === filter.key) {
                      if (filter.value && Array.isArray(value)) {
                        value.filter((item) => item !== filter.value).forEach((item) => search.append(key, item));
                      }
                      continue;
                    }
                    if (Array.isArray(value)) value.forEach((item) => search.append(key, item));
                    else if (value) search.set(key, value);
                  }
                  return (
                    <Link
                      key={`${filter.key}-${filter.label}`}
                      href={`/fields?${search.toString()}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-700 hover:border-navy-300"
                    >
                      {filter.label}
                      <X className="size-3" aria-hidden />
                    </Link>
                  );
                })}
                <Link href="/fields" className="text-xs font-semibold text-navy-400 underline-offset-4 hover:underline">
                  Tout effacer
                </Link>
              </div>
            ) : null}

            {results.items.length === 0 ? (
              <EmptyState
                title="Aucun terrain ne correspond à ces critères"
                description="Essayez d'élargir votre recherche, de retirer un filtre ou de choisir une autre ville."
                action={
                  <Button asChild variant="outline">
                    <Link href="/fields">Réinitialiser les filtres</Link>
                  </Button>
                }
              />
            ) : (
              <>
                <div className="mb-5 flex items-center justify-between text-xs text-navy-400">
                  <p>
                    Affichage de {(results.page - 1) * results.pageSize + 1}–
                    {Math.min(results.page * results.pageSize, results.total)} sur {results.total}
                  </p>
                  {activeCity ? <Badge variant="green">{activeCity.name}</Badge> : null}
                </div>

                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {results.items.map(({ field }) => (
                    <FieldCard key={field.id} field={field} />
                  ))}
                </div>

                {results.pages > 1 ? (
                  <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
                    {results.page > 1 ? (
                      <Button asChild variant="outline" size="sm">
                        <Link href={paginationParams(results.page - 1)}>Précédent</Link>
                      </Button>
                    ) : null}
                    {Array.from({ length: results.pages }, (_, index) => index + 1).map((number) => (
                      <Link
                        key={number}
                        href={paginationParams(number)}
                        aria-current={number === results.page ? "page" : undefined}
                        className={
                          number === results.page
                            ? "grid size-9 place-items-center rounded-full bg-navy-900 text-xs font-bold text-white"
                            : "grid size-9 place-items-center rounded-full border border-navy-200 bg-white text-xs font-semibold text-navy-600 hover:border-navy-300"
                        }
                      >
                        {number}
                      </Link>
                    ))}
                    {results.page < results.pages ? (
                      <Button asChild variant="outline" size="sm">
                        <Link href={paginationParams(results.page + 1)}>Suivant</Link>
                      </Button>
                    ) : null}
                  </nav>
                ) : null}
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
