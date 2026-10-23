import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowRight, Building2, UserRound } from "lucide-react";
import { registerAction } from "@/actions/auth";
import { Logo } from "@/components/brand/logo";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { getCurrentUser, safeCallbackUrl } from "@/lib/guards";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Créer un compte",
  description: "Créez votre compte joueur ou gérant PlayZone et réservez vos terrains en quelques secondes.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RegisterPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, user] = await Promise.all([searchParams, getCurrentUser()]);
  if (user) redirect("/");

  const error = single(params.error);
  const type = single(params.type) === "owner" ? "owner" : "customer";
  const callbackUrl = safeCallbackUrl(single(params.callbackUrl), "/");

  return (
    <div>
      <div className="mb-8 lg:hidden">
        <Logo />
      </div>

      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">Rejoignez PlayZone</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-navy-900">Créer un compte</h1>
      <p className="mt-2 text-sm text-navy-500">
        Réservez en quelques secondes, ou publiez vos terrains et gérez vos réservations.
      </p>

      <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl border border-navy-100 bg-navy-50/60 p-1.5">
        <Link
          href="/register?type=customer"
          className={cn(
            "flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
            type === "customer" ? "bg-white text-navy-900 shadow-sm" : "text-navy-500 hover:text-navy-800",
          )}
        >
          <UserRound className="size-4" aria-hidden /> Je suis joueur
        </Link>
        <Link
          href="/register?type=owner"
          className={cn(
            "flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
            type === "owner" ? "bg-white text-navy-900 shadow-sm" : "text-navy-500 hover:text-navy-800",
          )}
        >
          <Building2 className="size-4" aria-hidden /> Je suis gérant
        </Link>
      </div>

      {error ? (
        <Alert tone="error" className="mt-4">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" aria-hidden />
            {error}
          </span>
        </Alert>
      ) : null}

      <form action={registerAction} className="mt-5 space-y-4">
        <input type="hidden" name="accountType" value={type} />
        <input type="hidden" name="callbackUrl" value={callbackUrl} />

        <Field label="Nom complet" htmlFor="name">
          <Input id="name" name="name" autoComplete="name" required placeholder="Yasmine El Amrani" />
        </Field>

        {type === "owner" ? (
          <Field
            label="Nom de l'établissement"
            htmlFor="businessName"
            hint="Vous pourrez compléter vos informations légales après vérification."
          >
            <Input id="businessName" name="businessName" required placeholder="Complexe Atlas Sports" />
          </Field>
        ) : null}

        <Field label="Adresse e-mail" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required placeholder="vous@exemple.com" />
        </Field>

        <Field label="Téléphone (optionnel)" htmlFor="phone">
          <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+212 6 12 34 56 78" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mot de passe" htmlFor="password" hint="8 caractères minimum, dont un chiffre.">
            <Input id="password" name="password" type="password" autoComplete="new-password" required />
          </Field>
          <Field label="Confirmer" htmlFor="confirmPassword">
            <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required />
          </Field>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-navy-100 bg-white p-3 text-xs leading-relaxed text-navy-500">
          <Checkbox name="acceptTerms" required className="mt-0.5" />
          <span>
            J&apos;accepte les{" "}
            <span className="font-semibold text-navy-700">conditions d&apos;utilisation</span> et la{" "}
            <span className="font-semibold text-navy-700">politique de confidentialité</span> de PlayZone.
            Les paiements sont simulés dans cet environnement de démonstration.
          </span>
        </label>

        <SubmitButton className="w-full" pendingLabel="Création…">
          Créer mon compte <ArrowRight aria-hidden />
        </SubmitButton>
      </form>

      <p className="mt-5 text-center text-sm text-navy-500">
        Déjà inscrit ?{" "}
        <Link href="/login" className="font-semibold text-pitch-700 hover:underline">
          Se connecter
        </Link>
      </p>
    </div>
  );
}
