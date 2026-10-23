import Link from "next/link";
import { Compass, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <main id="main-content" className="grid min-h-dvh place-items-center bg-navy-50/40 px-5 py-16">
      <div className="w-full max-w-lg text-center">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-navy-100 text-navy-600">
          <SearchX className="size-8" aria-hidden />
        </span>
        <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">Erreur 404</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy-900">Cette page n&apos;existe pas</h1>
        <p className="mt-3 text-sm leading-relaxed text-navy-500">
          Le lien est peut-être obsolète, ou le terrain que vous cherchez n&apos;est plus publié.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild>
            <Link href="/fields">
              <Compass aria-hidden /> Explorer les terrains
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Retour à l&apos;accueil</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
