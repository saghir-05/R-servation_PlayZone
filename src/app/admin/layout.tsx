import Link from "next/link";
import { ArrowRight, ShieldCheck, Timer } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/shell";
import { requireAdmin } from "@/lib/guards";
import { ROLE_LABELS_FR } from "@/lib/labels";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();

  return (
    <DashboardShell
      portal="admin"
      userName={user.name}
      userEmail={user.email}
      roleLabel={ROLE_LABELS_FR[user.role] ?? user.role}
      subtitle="Console PlayZone"
      notice={
        <div className="flex flex-col gap-1 rounded-xl border border-navy-200 bg-white px-4 py-3 text-xs text-navy-600 sm:flex-row sm:items-center sm:justify-between">
          <p className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-pitch-700" aria-hidden />
            Accès super-administrateur · toutes les actions sensibles sont journalisées.
          </p>
          <p className="inline-flex items-center gap-1.5 text-navy-400">
            <Timer className="size-3.5" aria-hidden /> Environnement de démonstration
          </p>
        </div>
      }
    >
      {children}
      <footer className="mt-10 flex flex-col gap-2 border-t border-navy-100 pt-5 text-[11px] text-navy-400 sm:flex-row sm:items-center sm:justify-between">
        <p>PlayZone — administration · données de démonstration · paiements simulés.</p>
        <Link href="/" className="inline-flex items-center gap-1 font-semibold text-navy-600 hover:text-pitch-700">
          Retour au site <ArrowRight className="size-3" aria-hidden />
        </Link>
      </footer>
    </DashboardShell>
  );
}
