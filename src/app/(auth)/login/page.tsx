import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowRight, CheckCircle2, LockKeyhole, Mail } from "lucide-react";
import { loginAction } from "@/actions/auth";
import { Logo } from "@/components/brand/logo";
import { Alert } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { getCurrentUser, safeCallbackUrl } from "@/lib/guards";

export const metadata: Metadata = {
  title: "Connexion",
  description: "Connectez-vous à votre compte PlayZone pour réserver et gérer vos terrains.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, user] = await Promise.all([searchParams, getCurrentUser()]);
  const callbackUrl = safeCallbackUrl(single(params.callbackUrl), "/");
  if (user) redirect(callbackUrl);

  const error = single(params.error);
  const success = single(params.success);
  const email = single(params.email) ?? "";

  return (
    <div>
      <div className="mb-8 lg:hidden">
        <Logo />
      </div>

      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pitch-700">Bon retour</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-navy-900">Se connecter</h1>
      <p className="mt-2 text-sm text-navy-500">
        Accédez à vos réservations, vos favoris et votre espace gérant.
      </p>

      {error ? (
        <Alert tone="error" className="mt-5">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" aria-hidden />
            {error}
          </span>
        </Alert>
      ) : null}
      {success ? (
        <Alert tone="success" className="mt-5">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden />
            {success}
          </span>
        </Alert>
      ) : null}

      <form action={loginAction} className="mt-6 space-y-4">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <Field label="Adresse e-mail" htmlFor="email">
          <div className="relative">
            <Mail className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-navy-400" aria-hidden />
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              defaultValue={email}
              placeholder="vous@exemple.com"
              className="ps-10"
            />
          </div>
        </Field>
        <Field label="Mot de passe" htmlFor="password">
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-navy-400" aria-hidden />
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="••••••••"
              className="ps-10"
            />
          </div>
        </Field>
        <SubmitButton className="w-full" pendingLabel="Connexion…">
          Se connecter <ArrowRight aria-hidden />
        </SubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-navy-500">
        Pas encore de compte ?{" "}
        <Link href="/register" className="font-semibold text-pitch-700 hover:underline">
          Créer un compte gratuitement
        </Link>
      </p>

      <div className="mt-8 rounded-2xl border border-navy-100 bg-navy-50/60 p-4 text-xs leading-relaxed text-navy-500">
        <p className="font-bold text-navy-700">Comptes de démonstration</p>
        <p className="mt-1">
          Client : <span className="font-mono">client@playzone.ma</span> · Gérant :{" "}
          <span className="font-mono">owner@playzone.ma</span> · Admin :{" "}
          <span className="font-mono">admin@playzone.ma</span>
        </p>
        <p>
          Mot de passe : <span className="font-mono">PlayZone123!</span>
        </p>
      </div>
    </div>
  );
}
