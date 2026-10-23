"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Building2,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  CreditCard,
  Flag,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  Settings,
  ShieldCheck,
  Tag,
  Tags,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { initials, cn } from "@/lib/utils";

type Portal = "owner" | "admin";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  exact?: boolean;
};

const OWNER_NAV: NavItem[] = [
  { href: "/owner", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
  { href: "/owner/fields", label: "Terrains", icon: Building2 },
  { href: "/owner/calendar", label: "Calendrier", icon: CalendarRange },
  { href: "/owner/bookings", label: "Réservations", icon: CalendarDays },
  { href: "/owner/pricing", label: "Tarifs", icon: Tags },
  { href: "/owner/availability", label: "Disponibilités", icon: Gauge },
  { href: "/owner/customers", label: "Clients", icon: Users },
  { href: "/owner/payments", label: "Paiements", icon: Wallet },
  { href: "/owner/reports", label: "Rapports", icon: BarChart3 },
  { href: "/owner/settings", label: "Réglages", icon: Settings },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/admin/customers", label: "Clients", icon: Users },
  { href: "/admin/owners", label: "Gérants", icon: Building2 },
  { href: "/admin/facilities", label: "Établissements", icon: Flag },
  { href: "/admin/bookings", label: "Réservations", icon: CalendarDays },
  { href: "/admin/payments", label: "Paiements", icon: CreditCard },
  { href: "/admin/refunds", label: "Remboursements", icon: ReceiptText },
  { href: "/admin/promotions", label: "Promotions", icon: Tag },
  { href: "/admin/reports", label: "Rapports & audit", icon: BarChart3 },
  { href: "/admin/settings", label: "Réglages", icon: Settings },
];

export function DashboardShell({
  portal,
  userName,
  userEmail,
  roleLabel,
  subtitle,
  notice,
  children,
}: {
  portal: Portal;
  userName: string;
  userEmail: string;
  roleLabel: string;
  subtitle?: string | null;
  notice?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const nav = portal === "owner" ? OWNER_NAV : ADMIN_NAV;

  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const navContent = (
    <>
      <div className="flex items-center justify-between gap-3 px-5 py-5">
        <Logo variant="light" />
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="grid size-9 place-items-center rounded-full text-white/70 hover:bg-white/10 lg:hidden"
          aria-label="Fermer le menu"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>

      <div className="mx-4 mb-4 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-pitch-300">
          <ShieldCheck className="size-3.5" aria-hidden />
          {portal === "owner" ? "Espace gérant" : "Administration"}
        </p>
        <p className="mt-1 truncate text-sm font-semibold text-white">{subtitle ?? userName}</p>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4 scrollbar-thin" aria-label="Navigation du tableau de bord">
        {nav.map((item) => {
          const Icon = item.icon;
          const active = isActive(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                active
                  ? "bg-pitch-500 text-navy-950 shadow-[0_8px_20px_-12px_rgba(23,201,100,0.9)]"
                  : "text-white/70 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active ? "text-navy-950" : "text-white/50")} aria-hidden />
              <span className="flex-1">{item.label}</span>
              {active ? <ChevronRight className="size-3.5" aria-hidden /> : null}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="mb-2 flex items-center gap-2.5 rounded-xl px-2 py-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-pitch-500 text-[11px] font-bold text-navy-950">
            {initials(userName)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{userName}</p>
            <p className="truncate text-[11px] text-white/50">{roleLabel}</p>
          </div>
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-white/60 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="size-4" aria-hidden /> Se déconnecter
          </button>
        </form>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh bg-navy-50/40">
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-64 flex-col bg-navy-950 lg:flex">{navContent}</aside>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Fermer le menu"
            className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 start-0 flex w-72 max-w-[85vw] flex-col bg-navy-950 shadow-2xl">
            {navContent}
          </aside>
        </div>
      ) : null}

      <div className="lg:ps-64">
        <header className="sticky top-0 z-30 border-b border-navy-100 bg-white/90 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="grid size-10 place-items-center rounded-full border border-navy-200 text-navy-800 lg:hidden"
                aria-label="Ouvrir le menu"
              >
                <Menu className="size-5" aria-hidden />
              </button>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-bold uppercase tracking-[0.14em] text-pitch-700">
                  {portal === "owner" ? "Espace gérant" : "Administration PlayZone"}
                </p>
                <p className="truncate text-sm font-semibold text-navy-900">{subtitle ?? "Tableau de bord"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden text-end sm:block">
                <span className="block max-w-40 truncate text-xs font-semibold text-navy-800">{userEmail}</span>
                <span className="block text-[10px] text-navy-400">{roleLabel}</span>
              </span>
              <Button asChild variant="outline" size="sm">
                <Link href="/">Voir le site</Link>
              </Button>
            </div>
          </div>
        </header>

        {notice ? <div className="px-4 pt-4 sm:px-6 lg:px-8">{notice}</div> : null}

        <main id="main-content" className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
