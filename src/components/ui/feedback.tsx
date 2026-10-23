import * as React from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="max-w-2xl">
        {eyebrow ? (
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-2xl font-extrabold text-navy-900 sm:text-3xl">{title}</h1>
        {description ? <p className="mt-2 text-sm leading-relaxed text-navy-500">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  trend,
  className,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  trend?: { value: string; positive?: boolean };
  className?: string;
}) {
  return (
    <div className={cn("surface p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">{label}</p>
        {icon ? (
          <span className="grid size-9 place-items-center rounded-xl bg-pitch-50 text-pitch-700">{icon}</span>
        ) : null}
      </div>
      <p className="mt-3 text-2xl font-extrabold tracking-tight text-navy-900">{value}</p>
      <div className="mt-1 flex items-center gap-2">
        {trend ? (
          <span
            className={cn(
              "text-[11px] font-bold",
              trend.positive === false ? "text-red-600" : "text-pitch-700",
            )}
          >
            {trend.value}
          </span>
        ) : null}
        {hint ? <span className="text-xs text-navy-400">{hint}</span> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-navy-200 bg-navy-50/40 px-6 py-14 text-center">
      {icon ? <div className="mb-3 text-navy-300">{icon}</div> : null}
      <p className="text-sm font-bold text-navy-800">{title}</p>
      {description ? <p className="mt-1 max-w-md text-sm text-navy-500">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

type AlertTone = "error" | "success" | "info" | "warning";

export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: AlertTone;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const tones: Record<AlertTone, string> = {
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-pitch-200 bg-pitch-50 text-pitch-900",
    info: "border-sky-200 bg-sky-50 text-sky-900",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
  };
  return (
    <div className={cn("rounded-xl border px-4 py-3 text-sm", tones[tone], className)} role="status">
      {title ? <p className="font-bold">{title}</p> : null}
      <div className={title ? "mt-0.5" : undefined}>{children}</div>
    </div>
  );
}

export function StatusBadge({
  status,
  type = "booking",
}: {
  status: string;
  type?: "booking" | "payment" | "owner" | "facility" | "refund" | "field";
}) {
  const maps: Record<string, { label: string; tone: string }> = {
    PENDING: { label: type === "payment" ? "En attente" : "En attente", tone: "amber" },
    CONFIRMED: { label: "Confirmée", tone: "green" },
    CANCELLED: { label: "Annulée", tone: "red" },
    EXPIRED: { label: "Expirée", tone: "neutral" },
    COMPLETED: { label: "Terminée", tone: "blue" },
    NO_SHOW: { label: "Absence", tone: "red" },
    PAID: { label: "Payé", tone: "green" },
    AUTHORIZED: { label: "Autorisé", tone: "blue" },
    FAILED: { label: "Échoué", tone: "red" },
    REFUNDED: { label: "Remboursé", tone: "neutral" },
    PARTIALLY_REFUNDED: { label: "Part. remboursé", tone: "amber" },
    PROCESSED: { label: "Traité", tone: "green" },
    REQUESTED: { label: "Demandé", tone: "amber" },
    APPROVED: { label: "Approuvé", tone: "blue" },
    REJECTED: { label: "Rejeté", tone: "red" },
    VERIFIED: { label: "Vérifié", tone: "green" },
    SUSPENDED: { label: "Suspendu", tone: "red" },
    PUBLISHED: { label: "Publié", tone: "green" },
    DRAFT: { label: "Brouillon", tone: "neutral" },
    PAUSED: { label: "En pause", tone: "amber" },
    MAINTENANCE: { label: "Maintenance", tone: "amber" },
    PENDING_REVIEW: { label: "En validation", tone: "amber" },
  };
  const entry = maps[status] ?? { label: status, tone: "neutral" };
  const classes: Record<string, string> = {
    neutral: "border-navy-200 bg-navy-50 text-navy-600",
    green: "border-pitch-200 bg-pitch-50 text-pitch-800",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
    red: "border-red-200 bg-red-50 text-red-700",
    blue: "border-sky-200 bg-sky-50 text-sky-800",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold",
        classes[entry.tone],
      )}
    >
      {entry.label}
    </span>
  );
}

export function DemoNotice({ className }: { className?: string }) {
  return (
    <p
      className={cn(
        "rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900",
        className,
      )}
    >
      <strong>Démonstration :</strong> les établissements, prix et paiements affichés sont fictifs.
      Aucun argent réel n&apos;est débité avec le prestataire de paiement simulé.
    </p>
  );
}
