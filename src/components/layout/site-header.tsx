import Link from "next/link";
import { CalendarDays, Heart, LayoutDashboard, LogOut, Menu, ShieldCheck, UserRound } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { Logo } from "@/components/brand/logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import { getCurrentUser, type CurrentUser } from "@/lib/guards";
import { getDictionary } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";

export async function SiteHeader() {
  const [user, locale] = await Promise.all([getCurrentUser(), getLocale()]);
  const t = getDictionary(locale);

  return (
    <header className="sticky top-0 z-40 border-b border-navy-100/80 bg-white/90 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigation principale">
            <NavLink href="/fields">{t.nav.fields}</NavLink>
            <NavLink href="/#cities">{t.nav.cities}</NavLink>
            <NavLink href="/#how">{t.nav.how}</NavLink>
            <NavLink href="/owner">{t.nav.owner}</NavLink>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <LocaleSwitcher locale={locale} />
          <UserMenu user={user} />
          <MobileMenu user={user} />
        </div>
      </div>
    </header>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded-full px-3.5 py-2 text-sm font-semibold text-navy-600 transition hover:bg-navy-50 hover:text-navy-900"
    >
      {children}
    </Link>
  );
}

function MobileMenu({ user }: { user: CurrentUser | null }) {
  return (
    <details className="group relative md:hidden">
      <summary className="grid size-10 cursor-pointer list-none place-items-center rounded-full border border-navy-200 bg-white text-navy-800 [&::-webkit-details-marker]:hidden">
        <Menu className="size-5" aria-hidden />
        <span className="sr-only">Ouvrir le menu</span>
      </summary>
      <div className="absolute end-0 top-[calc(100%+0.5rem)] z-50 w-72 overflow-hidden rounded-2xl border border-navy-100 bg-white p-2 shadow-[var(--shadow-lift)]">
        <nav className="grid gap-0.5" aria-label="Navigation mobile">
          <MobileLink href="/fields">Terrains</MobileLink>
          <MobileLink href="/#cities">Villes</MobileLink>
          <MobileLink href="/#how">Comment ça marche</MobileLink>
          <MobileLink href="/owner">Espace gérant</MobileLink>
          {user ? (
            <>
              <div className="my-2 h-px bg-navy-100" />
              {user.role === "SUPER_ADMIN" ? (
                <MobileLink href="/admin" icon={<ShieldCheck className="size-4" />}>
                  Administration
                </MobileLink>
              ) : null}
              {user.role === "OWNER" || user.role === "STAFF" ? (
                <MobileLink href="/owner" icon={<LayoutDashboard className="size-4" />}>
                  Tableau de bord
                </MobileLink>
              ) : null}
              <MobileLink href="/my-bookings" icon={<CalendarDays className="size-4" />}>
                Mes réservations
              </MobileLink>
              <MobileLink href="/favorites" icon={<Heart className="size-4" />}>
                Mes favoris
              </MobileLink>
              <MobileLink href="/profile" icon={<UserRound className="size-4" />}>
                Mon profil
              </MobileLink>
              <form action={logoutAction} className="mt-1">
                <button
                  type="submit"
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                >
                  <LogOut className="size-4" aria-hidden />
                  Se déconnecter
                </button>
              </form>
            </>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-navy-100 pt-3">
              <Button asChild variant="outline" size="sm">
                <Link href="/login">Connexion</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/register">S&apos;inscrire</Link>
              </Button>
            </div>
          )}
        </nav>
      </div>
    </details>
  );
}

function MobileLink({
  href,
  children,
  icon,
}: {
  href: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-navy-700 hover:bg-navy-50"
    >
      {icon}
      {children}
    </Link>
  );
}
