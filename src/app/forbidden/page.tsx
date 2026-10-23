import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/guards";

export const metadata: Metadata = {
  title: "Accès refusé",
  description: "Vous n'avez pas les autorisations nécessaires pour accéder à cette page.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ForbiddenPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, user] = await Promise.all([searchParams, getCurrentUser()]);
  const reason = single(params.reason);

  const message =
    reason === "no-owner-profile"
      ? "Votre compte n'est pas encore associé à un établissement. Contactez notre équipe ou inscrivez votre établissement."
      : "Votre compte ne dispose pas des droits nécessaires pour consulter cette page.";

  return (
    <main id="main-content" className="grid min-h-dvh place-items-center bg-navy-50/40 px-5 py-16">
      <div className="w-full max-w-lg text-center">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-red-50 text-red-600">
          <ShieldAlert className="size-8" aria-hidden />
        </span>
        <h1 className="mt-5 text-3xl font-extrabold text-navy-900">Accès refusé</h1>
        <p className="mt-3 text-sm leading-relaxed text-navy-500">{message}</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild>
            <Link href="/">
              <ArrowLeft aria-hidden /> Retour à l&apos;accueil
            </Link>
          </Button>
          {!user ? (
            <Button asChild variant="outline">
              <Link href="/login">Se connecter avec un autre compte</Link>
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link href={user.role === "SUPER_ADMIN" ? "/admin" : user.role === "OWNER" || user.role === "STAFF" ? "/owner" : "/my-bookings"}>
                Aller à mon espace
              </Link>
            </Button>
          )}
        </div>
        <p className="mt-6 text-xs text-navy-400">
          Si vous pensez qu&apos;il s&apos;agit d&apos;une erreur, contactez le support à{" "}
          <span className="font-semibold text-navy-600">support@playzone.ma</span>.
        </p>
      </div>
    </main>
  );
}
