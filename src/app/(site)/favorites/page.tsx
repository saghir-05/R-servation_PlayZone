import type { Metadata } from "next";
import Link from "next/link";
import { Heart } from "lucide-react";
import { toggleFavoriteAction } from "@/actions/customer";
import { FieldCard } from "@/components/catalogue/field-card";
import { Button } from "@/components/ui/button";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { fieldCardInclude } from "@/lib/catalogue";
import { requireUser } from "@/lib/guards";

export const metadata: Metadata = {
  title: "Mes favoris",
  description: "Retrouvez les terrains de sport que vous avez enregistrés sur PlayZone.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function FavoritesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireUser("/favorites"), searchParams]);
  const success = single(params.success);
  const error = single(params.error);

  const favorites = await db.favorite.findMany({
    where: { userId: user.id },
    include: { field: { include: fieldCardInclude } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="container-page py-8 sm:py-10">
      <PageHeader
        eyebrow="Espace joueur"
        title="Mes favoris"
        description={`${favorites.length} terrain${favorites.length > 1 ? "s" : ""} enregistré${favorites.length > 1 ? "s" : ""}.`}
        actions={
          <Button asChild variant="outline">
            <Link href="/fields">Parcourir les terrains</Link>
          </Button>
        }
      />

      {error ? <Alert tone="error" className="mt-5">{error}</Alert> : null}
      {success ? <Alert tone="success" className="mt-5">{success}</Alert> : null}

      <div className="mt-6">
        {favorites.length === 0 ? (
          <EmptyState
            icon={<Heart className="size-8" aria-hidden />}
            title="Votre liste de favoris est vide"
            description="Cliquez sur le cœur d'un terrain pour le retrouver ici et comparer vos options plus tard."
            action={
              <Button asChild>
                <Link href="/fields">Découvrir les terrains</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {favorites.map((favorite) => (
              <div key={favorite.id} className="relative">
                <FieldCard field={favorite.field} />
                <form action={toggleFavoriteAction} className="absolute end-3 top-3 z-10">
                  <input type="hidden" name="fieldId" value={favorite.fieldId} />
                  <input type="hidden" name="returnTo" value="/favorites" />
                  <SubmitButton
                    size="icon"
                    variant="white"
                    className="size-9 rounded-full shadow-md"
                    aria-label="Retirer des favoris"
                    pendingLabel=""
                  >
                    <Heart className="size-4 fill-red-500 text-red-500" aria-hidden />
                  </SubmitButton>
                </form>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
