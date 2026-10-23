import Link from "next/link";
import {
  CalendarDays,
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/guards";
import { initials } from "@/lib/utils";

export function UserMenu({ user }: { user: CurrentUser | null }) {
  if (!user) {
    return (
      <div className="hidden items-center gap-2 md:flex">
        <Button asChild variant="ghost" size="sm">
          <Link href="/login">Connexion</Link>
        </Button>
        <Button asChild size="sm">
          <Link href="/register">Créer un compte</Link>
        </Button>
      </div>
    );
  }

  const isManagement = user.role === "OWNER" || user.role === "STAFF";

  return (
    <details className="group relative hidden md:block">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-navy-200 bg-white py-1 pe-2.5 ps-1 text-sm font-semibold text-navy-800 transition hover:border-navy-300 [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 place-items-center rounded-full bg-navy-900 text-[11px] font-bold text-white">
          {initials(user.name)}
        </span>
        <span className="max-w-28 truncate">{user.name.split(" ")[0]}</span>
        <ChevronDown className="size-3.5 text-navy-400 transition group-open:rotate-180" aria-hidden />
      </summary>
      <div className="absolute end-0 top-[calc(100%+0.5rem)] z-50 w-64 overflow-hidden rounded-2xl border border-navy-100 bg-white p-1.5 shadow-[var(--shadow-lift)]">
        <div className="border-b border-navy-100 px-3 py-2.5">
          <p className="truncate text-sm font-bold text-navy-900">{user.name}</p>
          <p className="truncate text-xs text-navy-400">{user.email}</p>
        </div>
        <nav className="py-1.5" aria-label="Menu du compte">
          {user.role === "SUPER_ADMIN" ? (
            <MenuLink href="/admin" icon={<ShieldCheck className="size-4" />}>
              Administration
            </MenuLink>
          ) : null}
          {isManagement ? (
            <MenuLink href="/owner" icon={<LayoutDashboard className="size-4" />}>
              Espace gérant
            </MenuLink>
          ) : null}
          <MenuLink href="/my-bookings" icon={<CalendarDays className="size-4" />}>
            Mes réservations
          </MenuLink>
          <MenuLink href="/favorites" icon={<Heart className="size-4" />}>
            Mes favoris
          </MenuLink>
          <MenuLink href="/profile" icon={<UserRound className="size-4" />}>
            Mon profil
          </MenuLink>
        </nav>
        <form action={logoutAction} className="border-t border-navy-100 pt-1.5">
          <button
            type="submit"
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50"
          >
            <LogOut className="size-4" aria-hidden />
            Se déconnecter
          </button>
        </form>
      </div>
    </details>
  );
}

function MenuLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-navy-700 transition hover:bg-navy-50 hover:text-navy-900"
    >
      {icon}
      {children}
    </Link>
  );
}
