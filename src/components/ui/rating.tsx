import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function RatingStars({
  rating,
  count,
  size = "sm",
  className,
}: {
  rating: number | null | undefined;
  count?: number;
  size?: "sm" | "md";
  className?: string;
}) {
  const value = Math.round((rating ?? 0) * 10) / 10;
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <Star
        className={cn("fill-amber-400 text-amber-400", size === "sm" ? "size-3.5" : "size-4")}
        aria-hidden
      />
      <span className={cn("font-semibold text-navy-800", size === "sm" ? "text-xs" : "text-sm")}>
        {value > 0 ? value.toFixed(1) : "—"}
      </span>
      {typeof count === "number" ? (
        <span className={cn("text-navy-400", size === "sm" ? "text-xs" : "text-sm")}>({count})</span>
      ) : null}
    </span>
  );
}
