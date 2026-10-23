import { CalendarDays, MapPin, Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form-controls";

type Option = { value: string; label: string };

export function SearchBar({
  cities,
  sports,
  defaults,
  tone = "light",
  compact = false,
  showQuery = true,
}: {
  cities: Option[];
  sports: Option[];
  defaults?: { city?: string; sport?: string; date?: string; q?: string };
  tone?: "light" | "dark";
  compact?: boolean;
  showQuery?: boolean;
}) {
  const dark = tone === "dark";

  return (
    <form
      action="/fields"
      method="get"
      className={
        dark
          ? "rounded-[1.35rem] border border-white/15 bg-white/10 p-2 shadow-2xl backdrop-blur-xl"
          : "surface p-2"
      }
    >
      <div className={compact ? "grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto]" : "grid gap-2 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]"}>
        {showQuery ? (
          <label className="relative flex items-center">
            <Search className={`pointer-events-none absolute start-3.5 size-4 ${dark ? "text-white/50" : "text-navy-400"}`} aria-hidden />
            <span className="sr-only">Rechercher</span>
            <Input
              name="q"
              defaultValue={defaults?.q}
              placeholder="Terrain, quartier, établissement…"
              className={
                dark
                  ? "h-12 border-transparent bg-white/10 ps-10 text-white placeholder:text-white/45 focus:border-pitch-400 focus:bg-white/15"
                  : "h-12 ps-10"
              }
            />
          </label>
        ) : null}

        <label className="relative flex items-center">
          <MapPin className={`pointer-events-none absolute start-3.5 size-4 ${dark ? "text-white/50" : "text-navy-400"}`} aria-hidden />
          <span className="sr-only">Ville</span>
          <Select
            name="city"
            defaultValue={defaults?.city ?? ""}
            className={
              dark
                ? "h-12 border-transparent bg-white/10 ps-10 text-white focus:border-pitch-400"
                : "h-12 ps-10"
            }
          >
            <option value="">Toutes les villes</option>
            {cities.map((city) => (
              <option key={city.value} value={city.value}>
                {city.label}
              </option>
            ))}
          </Select>
        </label>

        <label className="relative flex items-center">
          <SlidersHorizontal className={`pointer-events-none absolute start-3.5 size-4 ${dark ? "text-white/50" : "text-navy-400"}`} aria-hidden />
          <span className="sr-only">Sport</span>
          <Select
            name="sport"
            defaultValue={defaults?.sport ?? ""}
            className={
              dark
                ? "h-12 border-transparent bg-white/10 ps-10 text-white focus:border-pitch-400"
                : "h-12 ps-10"
            }
          >
            <option value="">Tous les sports</option>
            {sports.map((sport) => (
              <option key={sport.value} value={sport.value}>
                {sport.label}
              </option>
            ))}
          </Select>
        </label>

        <label className="relative flex items-center">
          <CalendarDays className={`pointer-events-none absolute start-3.5 size-4 ${dark ? "text-white/50" : "text-navy-400"}`} aria-hidden />
          <span className="sr-only">Date</span>
          <Input
            type="date"
            name="date"
            defaultValue={defaults?.date}
            className={
              dark
                ? "h-12 border-transparent bg-white/10 ps-10 text-white focus:border-pitch-400"
                : "h-12 ps-10"
            }
          />
        </label>

        <Button type="submit" size="lg" className="h-12 w-full lg:w-auto lg:px-8">
          <Search className="size-4" aria-hidden />
          Rechercher
        </Button>
      </div>
    </form>
  );
}
