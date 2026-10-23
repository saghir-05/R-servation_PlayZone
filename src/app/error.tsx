"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[playzone] unhandled error", error);
  }, [error]);

  return (
    <main id="main-content" className="grid min-h-dvh place-items-center bg-navy-50/40 px-5 py-16">
      <div className="w-full max-w-lg text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <TriangleAlert className="size-8" aria-hidden />
        </span>
        <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700">Erreur inattendue</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy-900">Quelque chose s&apos;est mal passé</h1>
        <p className="mt-3 text-sm leading-relaxed text-navy-500">
          Une erreur inattendue est survenue. Vous pouvez réessayer ou revenir à l&apos;accueil.
          {error.digest ? (
            <span className="mt-2 block font-mono text-[11px] text-navy-400">Référence : {error.digest}</span>
          ) : null}
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button type="button" onClick={reset}>
            <RefreshCw aria-hidden /> Réessayer
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Retour à l&apos;accueil</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
