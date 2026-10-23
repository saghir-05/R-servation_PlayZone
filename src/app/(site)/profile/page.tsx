import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CalendarCheck, Heart, LockKeyhole, Mail, ShieldCheck, UserRound } from "lucide-react";
import {
  changePasswordAction,
  markNotificationsReadAction,
  updateProfileAction,
} from "@/actions/customer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, PageHeader, StatCard } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { requireUser } from "@/lib/guards";
import { LOCALES, LOCALE_LABELS, localeToIntl } from "@/lib/i18n";
import { ROLE_LABELS_FR } from "@/lib/labels";
import { SUPPORTED_CURRENCIES } from "@/lib/money";

export const metadata: Metadata = {
  title: "Mon profil",
  description: "Gérez vos informations PlayZone, vos préférences de langue et vos notifications.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireUser("/profile"), searchParams]);
  const error = single(params.error);
  const success = single(params.success);

  const [notifications, bookingCount, favoriteCount] = await Promise.all([
    db.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    db.booking.count({ where: { customerId: user.id } }),
    db.favorite.count({ where: { userId: user.id } }),
  ]);

  const unread = notifications.filter((row) => !row.readAt).length;
  const locale = LOCALES.includes(user.locale as (typeof LOCALES)[number])
    ? (user.locale as (typeof LOCALES)[number])
    : "fr";

  return (
    <div className="container-page py-8 sm:py-10">
      <PageHeader
        eyebrow="Espace joueur"
        title="Mon profil"
        description="Vos informations personnelles, préférences et notifications."
        actions={
          <Badge variant="green">
            <ShieldCheck className="size-3.5" aria-hidden /> {ROLE_LABELS_FR[user.role] ?? user.role}
          </Badge>
        }
      />

      {error ? <Alert tone="error" className="mt-5">{error}</Alert> : null}
      {success ? <Alert tone="success" className="mt-5">{success}</Alert> : null}

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Réservations" value={bookingCount} icon={<CalendarCheck className="size-4" aria-hidden />} />
        <StatCard label="Terrains favoris" value={favoriteCount} icon={<Heart className="size-4" aria-hidden />} />
        <StatCard label="Notifications non lues" value={unread} icon={<Bell className="size-4" aria-hidden />} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Informations personnelles</CardTitle>
              <CardDescription>Ces informations apparaissent sur vos confirmations de réservation.</CardDescription>
            </CardHeader>
            <CardContent>
              <form action={updateProfileAction} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Nom complet" htmlFor="name">
                    <Input id="name" name="name" defaultValue={user.name} required autoComplete="name" />
                  </Field>
                  <Field label="Téléphone" htmlFor="phone">
                    <Input id="phone" name="phone" type="tel" defaultValue={user.phone ?? ""} autoComplete="tel" />
                  </Field>
                </div>

                <Field label="Adresse e-mail" htmlFor="email" hint="L'adresse e-mail ne peut pas être modifiée depuis cette page.">
                  <Input id="email" type="email" defaultValue={user.email} disabled className="ps-10" />
                </Field>

                <Field label="Photo de profil (URL)" htmlFor="image" hint="Lien vers une image carrée, JPG ou PNG.">
                  <Input id="image" name="image" type="url" defaultValue={user.image ?? ""} placeholder="https://…" />
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Langue de l'interface" htmlFor="locale">
                    <Select id="locale" name="locale" defaultValue={locale}>
                      {LOCALES.map((value) => (
                        <option key={value} value={value}>
                          {LOCALE_LABELS[value]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Devise d'affichage" htmlFor="currency">
                    <Select id="currency" name="currency" defaultValue={user.currency}>
                      {SUPPORTED_CURRENCIES.map((value) => (
                        <option key={value.code} value={value.code}>
                          {value.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>

                <div className="flex items-center gap-3 border-t border-navy-100 pt-4">
                  <SubmitButton pendingLabel="Enregistrement…">Enregistrer les modifications</SubmitButton>
                  <Button asChild variant="ghost" type="button">
                    <Link href="/my-bookings">Mes réservations</Link>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card id="security">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <LockKeyhole className="size-4 text-pitch-700" aria-hidden /> Sécurité
              </CardTitle>
              <CardDescription>Choisissez un mot de passe robuste et unique.</CardDescription>
            </CardHeader>
            <CardContent>
              <form action={changePasswordAction} className="space-y-4">
                <Field label="Mot de passe actuel" htmlFor="currentPassword">
                  <Input id="currentPassword" name="currentPassword" type="password" required autoComplete="current-password" />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Nouveau mot de passe" htmlFor="newPassword" hint="8 caractères minimum, dont un chiffre.">
                    <Input id="newPassword" name="newPassword" type="password" required autoComplete="new-password" />
                  </Field>
                  <Field label="Confirmer le mot de passe" htmlFor="confirmPassword">
                    <Input id="confirmPassword" name="confirmPassword" type="password" required autoComplete="new-password" />
                  </Field>
                </div>
                <SubmitButton pendingLabel="Mise à jour…">Mettre à jour le mot de passe</SubmitButton>
              </form>
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="size-4 text-pitch-700" aria-hidden /> Notifications
                </CardTitle>
                <CardDescription>{unread} non lue{unread > 1 ? "s" : ""}</CardDescription>
              </div>
              {unread > 0 ? (
                <form action={markNotificationsReadAction}>
                  <SubmitButton size="sm" variant="ghost" pendingLabel="…">
                    Tout lire
                  </SubmitButton>
                </form>
              ) : null}
            </CardHeader>
            <CardContent className="p-0 pb-2">
              {notifications.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-navy-400">Aucune notification pour le moment.</p>
              ) : (
                <ul className="divide-y divide-navy-100">
                  {notifications.map((notification) => (
                    <li key={notification.id} className="px-5 py-3">
                      <div className="flex items-start gap-2">
                        <span
                          className={
                            notification.readAt
                              ? "mt-1.5 size-1.5 shrink-0 rounded-full bg-navy-200"
                              : "mt-1.5 size-1.5 shrink-0 rounded-full bg-pitch-500"
                          }
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-navy-800">{notification.title}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-navy-500">{notification.body}</p>
                          <p className="mt-1 text-[10px] text-navy-400">
                            {formatDateTime(notification.createdAt, "Africa/Casablanca", localeToIntl(locale))}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {user.role === "OWNER" || user.role === "STAFF" ? (
            <Card>
              <CardHeader>
                <CardTitle>Espace gérant</CardTitle>
                <CardDescription>{user.ownerName ?? "Votre établissement"}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild className="w-full">
                  <Link href="/owner">Ouvrir le tableau de bord</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserRound className="size-4 text-pitch-700" aria-hidden /> Devenir gérant
                </CardTitle>
                <CardDescription>
                  Publiez vos terrains sur PlayZone et recevez des réservations en ligne.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild variant="outline" className="w-full">
                  <Link href="/register?type=owner">
                    <Mail aria-hidden /> Créer un espace gérant
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
