import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({
  variant = "dark",
  className,
}: {
  variant?: "dark" | "light";
  className?: string;
}) {
  return (
    <Link href="/" className={cn("inline-flex items-center gap-2.5", className)} aria-label="PlayZone — accueil">
      <span className="relative grid size-9 place-items-center overflow-hidden rounded-xl bg-pitch-500 shadow-[0_8px_20px_-8px_rgba(23,201,100,0.9)]">
        <svg viewBox="0 0 24 24" className="size-5 text-navy-950" fill="none" aria-hidden>
          <rect x="3" y="4.5" width="18" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
          <path d="M12 4.5v15" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" />
          <path d="M3 9h2.5v6H3M21 9h-2.5v6H21" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      </span>
      <span
        className={cn(
          "text-[1.35rem] font-extrabold tracking-tight",
          variant === "light" ? "text-white" : "text-navy-900",
        )}
      >
        Play<span className="text-pitch-500">Zone</span>
      </span>
    </Link>
  );
}
