import Link from "next/link";
import { ArrowRight, Clock3 } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/shell";
import { Alert } from "@/components/ui/feedback";
import { requireOwner } from "@/lib/guards";
import { ROLE_LABELS_FR } from "@/lib/labels";

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireOwner();

  const notice =
    user.ownerStatus === "PENDING" ? (
      <Alert tone="warning" title="Vérification en cours">
        Votre établissement <strong>{user.ownerName}</strong> est en attente de validation par notre équipe.
        Vous pouvez préparer vos terrains, mais ils ne seront visibles qu&apos;après vérification.
      </Alert>
    ) : user.ownerStatus === "REJECTED" ? (
      <Alert tone="error" title="Dossier refusé">
        Votre dossier gérant n&apos;a pas été validé. Mettez à jour vos informations ou contactez le support à{" "}
        <Link href="mailto:support@playzone.ma" className="font-semibold underline">
          support@playzone.ma
        </Link>
        .
      </Alert>
    ) : user.ownerStatus === "SUSPENDED" ? (
      <Alert tone="error" title="Compte suspendu">
        Votre accès gérant est suspendu. Les réservations et paiements existants restent consultables.{" "}
        <Link href="mailto:support@playzone.ma" className="font-semibold underline">
          Contacter le support
        </Link>
        .
      </Alert>
    ) : null;

  return (
    <DashboardShell
      portal="owner"
      userName={user.name}
      userEmail={user.email}
      roleLabel={ROLE_LABELS_FR[user.role] ?? user.role}
      subtitle={user.ownerName}
      notice={notice}
    >
      {children}
      <footer className="mt-10 flex flex-col gap-2 border-t border-navy-100 pt-5 text-[11px] text-navy-400 sm:flex-row sm:items-center sm:justify-between">
        <p className="inline-flex items-center gap-1.5">
          <Clock3 className="size-3.5" aria-hidden /> Fuseau par défaut : Africa/Casablanca · Paiements simulés en
          démonstration.
        </p>
        <Link href="/" className="inline-flex items-center gap-1 font-semibold text-navy-600 hover:text-pitch-700">
          Retour au site <ArrowRight className="size-3" aria-hidden />
        </Link>
      </footer>
    </DashboardShell>
  );
}
