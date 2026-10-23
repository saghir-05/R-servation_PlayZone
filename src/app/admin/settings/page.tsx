import type { Metadata } from "next";
import Link from "next/link";
import {
  BadgeCheck,
  CircleDollarSign,
  Clock3,
  Database,
  Fingerprint,
  Mail,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { savePlatformSettingsAction } from "@/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { env, isEmailConfigured, isStripeConfigured } from "@/lib/env";
import { requireAdmin } from "@/lib/guards";
import { SETTING_KEYS, getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Réglages de la plateforme" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function mask(value: string, visible = 4): string {
  if (!value) return "—";
  if (value.length <= visible) return "•".repeat(value.length);
  return `${"•".repeat(Math.max(4, value.length - visible))}${value.slice(-visible)}`;
}

export default async function AdminSettingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("/admin/settings");
  const params = await searchParams;
  const error = single(params.error);
  const success = single(params.success);

  const settings = await getSettings();
  const stripeReady = isStripeConfigured();
  const emailReady = isEmailConfigured();
  const usingStripe = env.paymentProvider === "stripe";
  const paymentProvider = usingStripe ? (stripeReady ? "Stripe (actif)" : "Stripe (non configuré)") : "Simulé (démonstration)";
  const pglite = Boolean(env.pgliteDataDir);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Réglages de la plateforme"
        description="Paramètres globaux appliqués par défaut aux nouveaux établissements, à la tarification et aux encaissements."
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/reports">
              <Fingerprint aria-hidden /> Journal d&apos;audit
            </Link>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      {!stripeReady || !emailReady ? (
        <Alert tone="info" title="Intégrations en mode démonstration">
          <p>
            {stripeReady
              ? "Stripe est configuré. "
              : "Stripe n'est pas configuré : les paiements en ligne sont simulés et aucun débit réel n'est effectué. "}
            {emailReady
              ? "Les e-mails sont envoyés via SMTP."
              : "SMTP n'est pas configuré : les notifications e-mail sont enregistrées en base mais non expédiées."}
          </p>
        </Alert>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr] xl:items-start">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <SettingsIcon className="size-4 text-pitch-700" aria-hidden /> Paramètres généraux
            </CardTitle>
            <p className="text-xs text-navy-400">
              Ces valeurs servent de référence à la plateforme. Les établissements peuvent les surcharger dans leurs
              propres réglages.
            </p>
          </CardHeader>
          <CardContent>
            <form action={savePlatformSettingsAction} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Commission PlayZone (%)"
                  htmlFor="commissionRate"
                  hint="Taux par défaut prélevé sur les encaissements des gérants."
                >
                  <Input
                    id="commissionRate"
                    name="commissionRate"
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    defaultValue={settings[SETTING_KEYS.commissionRate]}
                    required
                  />
                </Field>
                <Field label="Devise par défaut" htmlFor="currency" hint="Utilisée pour les nouveaux établissements.">
                  <Select id="currency" name="currency" defaultValue={settings[SETTING_KEYS.currency]}>
                    <option value="MAD">MAD — Dirham marocain</option>
                    <option value="EUR">EUR — Euro</option>
                    <option value="USD">USD — Dollar américain</option>
                  </Select>
                </Field>
                <Field
                  label="Durée de blocage (minutes)"
                  htmlFor="holdMinutes"
                  hint="Temps pendant lequel un créneau est réservé avant paiement."
                >
                  <Input
                    id="holdMinutes"
                    name="holdMinutes"
                    type="number"
                    min="5"
                    max="120"
                    step="1"
                    defaultValue={settings[SETTING_KEYS.holdMinutes]}
                    required
                  />
                </Field>
                <Field
                  label="Réservation à l'avance (jours)"
                  htmlFor="maxAdvanceDays"
                  hint="Profondeur maximale du calendrier de réservation."
                >
                  <Input
                    id="maxAdvanceDays"
                    name="maxAdvanceDays"
                    type="number"
                    min="1"
                    max="365"
                    step="1"
                    defaultValue={settings[SETTING_KEYS.maxAdvanceDays]}
                    required
                  />
                </Field>
                <Field
                  label="E-mail de support"
                  htmlFor="supportEmail"
                  className="sm:col-span-2"
                  hint="Affiché aux clients et gérants dans les messages d'assistance."
                >
                  <Input
                    id="supportEmail"
                    name="supportEmail"
                    type="email"
                    defaultValue={settings[SETTING_KEYS.supportEmail]}
                    required
                  />
                </Field>
              </div>

              <div className="rounded-xl border border-navy-100 bg-navy-50/60 p-3 text-[11px] text-navy-500">
                <p className="flex items-center gap-1.5 font-semibold text-navy-700">
                  <ShieldCheck className="size-3.5" aria-hidden /> Effet des réglages
                </p>
                <ul className="mt-1 list-inside list-disc space-y-0.5">
                  <li>La commission est appliquée aux nouvelles réservations confirmées.</li>
                  <li>Le délai de blocage s&apos;applique uniquement aux nouveaux créneaux en ligne.</li>
                  <li>Chaque enregistrement est tracé dans le journal d&apos;audit.</li>
                </ul>
              </div>

              <div className="border-t border-navy-100 pt-4">
                <SubmitButton pendingLabel="Enregistrement…">
                  <Save aria-hidden /> Enregistrer les réglages
                </SubmitButton>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Wallet className="size-4 text-pitch-700" aria-hidden /> Paiements
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                <span className="text-navy-500">Prestataire</span>
                <Badge variant={usingStripe && stripeReady ? "green" : "amber"}>{paymentProvider}</Badge>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                <span className="text-navy-500">Clé secrète Stripe</span>
                <span className="font-mono text-[10px] text-navy-700">{mask(env.stripeSecretKey)}</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                <span className="text-navy-500">Secret webhook</span>
                <span className="font-mono text-[10px] text-navy-700">{mask(env.paymentWebhookSecret)}</span>
              </div>
              <div className="rounded-xl bg-navy-50 px-3 py-2">
                <p className="font-semibold text-navy-700">URL de webhook</p>
                <p className="mt-0.5 break-all font-mono text-[10px] text-navy-500">
                  {env.appUrl}/api/payments/webhook
                </p>
              </div>
              <p className="text-[11px] text-navy-400">
                Le prestataire est choisi par la variable d&apos;environnement <code>PAYMENT_PROVIDER</code>{" "}
                (<code>simulated</code> ou <code>stripe</code>). Les remboursements utilisent le même prestataire.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Mail className="size-4 text-pitch-700" aria-hidden /> E-mails transactionnels
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                <span className="text-navy-500">Statut SMTP</span>
                <Badge variant={emailReady ? "green" : "neutral"}>{emailReady ? "Configuré" : "Non configuré"}</Badge>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                <span className="text-navy-500">Serveur</span>
                <span className="font-mono text-[10px] text-navy-700">
                  {emailReady ? `${env.smtpHost}:${env.smtpPort}` : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                <span className="text-navy-500">Expéditeur</span>
                <span className="max-w-[14rem] truncate text-[10px] text-navy-700">{env.smtpFrom}</span>
              </div>
              <p className="text-[11px] text-navy-400">
                Sans SMTP, les messages sont journalisés et marqués « non envoyé ». Aucun e-mail n&apos;est simulé comme
                livré.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="size-4 text-pitch-700" aria-hidden /> Système
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                <span className="flex items-center gap-1.5 text-navy-500">
                  <Database className="size-3.5" aria-hidden /> Base de données
                </span>
                <Badge variant="outline">{pglite ? "PGlite locale" : "PostgreSQL"}</Badge>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                <span className="flex items-center gap-1.5 text-navy-500">
                  <Clock3 className="size-3.5" aria-hidden /> Fuseau par défaut
                </span>
                <span className="font-mono text-[10px] text-navy-700">{env.defaultTimezone}</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                <span className="flex items-center gap-1.5 text-navy-500">
                  <CircleDollarSign className="size-3.5" aria-hidden /> Devise d&apos;affichage
                </span>
                <span className="font-mono text-[10px] text-navy-700">{settings[SETTING_KEYS.currency]}</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-2">
                <span className="flex items-center gap-1.5 text-navy-500">
                  <BadgeCheck className="size-3.5" aria-hidden /> Environnement
                </span>
                <span className="font-mono text-[10px] text-navy-700">{env.isProduction ? "production" : "développement"}</span>
              </div>
              <p className="text-[11px] text-navy-400">
                Les valeurs sensibles sont lues depuis <code>.env</code> et ne sont jamais exposées au navigateur.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
