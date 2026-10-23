import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, MapPin, Star, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fieldCover, fieldMinimumPrice, fieldRating, type FieldCardData } from "@/lib/catalogue";
import { formatCents } from "@/lib/money";
import { SURFACE_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function FieldCard({
  field,
  className,
  compact = false,
}: {
  field: FieldCardData;
  className?: string;
  compact?: boolean;
}) {
  const cover = fieldCover(field);
  const minPrice = fieldMinimumPrice(field);
  const { rating, count } = fieldRating(field);

  return (
    <article
      className={cn(
        "group surface overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]",
        className,
      )}
    >
      <Link href={`/fields/${field.slug}`} className="block">
        <div className={cn("relative overflow-hidden bg-navy-100", compact ? "aspect-[16/10]" : "aspect-[4/3]")}>
          {cover ? (
            <Image
              src={cover}
              alt={`${field.name} — ${field.facility.name}`}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className="object-cover transition duration-700 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="hero-mesh h-full w-full" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-navy-950/70 via-navy-950/5 to-transparent" />
          <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
            <Badge variant="dark" className="backdrop-blur-md">
              {field.sport.name}
            </Badge>
            {field.facility.isDemo ? (
              <Badge variant="dark" className="backdrop-blur-md">
                Démo
              </Badge>
            ) : null}
          </div>
          <div className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-3 text-white">
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                {field.facility.name}
              </p>
              <h3 className="truncate text-base font-bold">{field.name}</h3>
            </div>
            <span className="shrink-0 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">
              {SURFACE_LABELS[field.surface] ?? field.surface}
            </span>
          </div>
        </div>
      </Link>

      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-navy-500">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5 text-navy-400" aria-hidden />
            {field.facility.city}
          </span>
          <span className="inline-flex items-center gap-1">
            <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden />
            {rating ? rating.toFixed(1) : "Nouveau"}
            {count > 0 ? <span className="text-navy-400">({count})</span> : null}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5 text-navy-400" aria-hidden />
            {field.capacity} joueurs
          </span>
        </div>

        <div className="flex items-end justify-between gap-3 border-t border-navy-100 pt-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-navy-400">À partir de</p>
            <p className="text-lg font-extrabold text-navy-900">
              {minPrice !== null ? formatCents(minPrice, field.facility.currency) : "—"}
              <span className="ms-1 text-[11px] font-medium text-navy-400">/ h</span>
            </p>
          </div>
          <Link
            href={`/fields/${field.slug}`}
            className="inline-flex items-center gap-1 rounded-full bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition group-hover:bg-pitch-500 group-hover:text-navy-950"
          >
            Réserver
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}
