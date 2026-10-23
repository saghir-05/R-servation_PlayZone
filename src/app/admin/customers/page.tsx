import type { Metadata } from "next";
import Link from "next/link";
import { Filter, Search, ShieldCheck, UserCheck, UserX, Users } from "lucide-react";
import { setUserRoleAction, toggleUserActiveAction } from "@/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form-controls";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { formatInstant } from "@/lib/dates";
import { requireAdmin } from "@/lib/guards";
import { ROLE_LABELS_FR } from "@/lib/labels";
import { initials } from "@/lib/utils";

export const metadata: Metadata = { title: "Clients & comptes" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const ROLES = ["CUSTOMER", "OWNER", "STAFF", "SUPER_ADMIN"] as const;

export default async function AdminCustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [admin, params] = await Promise.all([requireAdmin("/admin/customers"), searchParams]);
  const error = single(params.error);
  const success = single(params.success);
  const q = single(params.q)?.trim();
  const role = single(params.role);
  const active = single(params.active);
  const page = Math.max(1, Number(single(params.page)) || 1);
  const pageSize = 25;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const where = {
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
            { phone: { contains: q } },
          ],
        }
      : {}),
    ...(role && ROLES.includes(role as (typeof ROLES)[number]) ? { role: role as (typeof ROLES)[number] } : {}),
    ...(active === "1" ? { isActive: true } : active === "0" ? { isActive: false } : {}),
  };

  const [users, total, totalActive, newThisMonth, totalCustomers] = await Promise.all([
    db.user.findMany({
      where,
      include: {
        ownerProfile: { select: { id: true, businessName: true, status: true } },
        staffMemberships: {
          where: { isActive: true },
          include: { owner: { select: { businessName: true } } },
          take: 1,
        },
        _count: { select: { bookings: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.user.count({ where }),
    db.user.count({ where: { isActive: true } }),
    db.user.count({ where: { createdAt: { gte: monthStart } } }),
    db.user.count({ where: { role: "CUSTOMER" } }),
  ]);

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const buildPage = (target: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "page") continue;
      if (Array.isArray(value)) value.forEach((item) => search.append(key, item));
      else if (value) search.set(key, value);
    }
    search.set("page", String(target));
    return `/admin/customers?${search.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Communauté"
        title="Clients & comptes"
        description="Recherchez un joueur, contrôlez son statut et ajustez ses droits d'accès."
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Comptes" value={total} hint="selon les filtres" icon={<Users className="size-4" aria-hidden />} />
        <StatCard label="Clients" value={totalCustomers} hint="rôle client" icon={<UserCheck className="size-4" aria-hidden />} />
        <StatCard label="Comptes actifs" value={totalActive} hint="connexion autorisée" icon={<ShieldCheck className="size-4" aria-hidden />} />
        <StatCard label="Nouveaux ce mois" value={newThisMonth} hint="inscriptions" icon={<UserX className="size-4" aria-hidden />} />
      </div>

      <Card>
        <CardContent className="pt-5">
          <form action="/admin/customers" method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div className="lg:col-span-2">
              <label htmlFor="q" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Recherche
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-400" aria-hidden />
                <Input id="q" name="q" defaultValue={q ?? ""} placeholder="Nom, e-mail, téléphone…" className="h-10 ps-9" />
              </div>
            </div>
            <div>
              <label htmlFor="role" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Rôle
              </label>
              <Select id="role" name="role" defaultValue={role ?? ""} className="h-10">
                <option value="">Tous</option>
                {ROLES.map((value) => (
                  <option key={value} value={value}>
                    {ROLE_LABELS_FR[value]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="active" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Statut
              </label>
              <Select id="active" name="active" defaultValue={active ?? ""} className="h-10">
                <option value="">Tous</option>
                <option value="1">Actifs</option>
                <option value="0">Désactivés</option>
              </Select>
            </div>
            <Button type="submit" size="sm" className="h-10">
              <Filter aria-hidden /> Filtrer
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          {users.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<Users className="size-8" aria-hidden />}
                title="Aucun compte trouvé"
                description="Ajustez la recherche ou les filtres."
              />
            </div>
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Utilisateur</TH>
                  <TH>Rôle</TH>
                  <TH>Profil gérant</TH>
                  <TH className="text-end">Réservations</TH>
                  <TH>Inscription</TH>
                  <TH>Statut</TH>
                  <TH className="text-end">Actions</TH>
                </tr>
              </THead>
              <TBody>
                {users.map((user) => (
                  <TR key={user.id}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy-100 text-[11px] font-bold text-navy-600">
                          {initials(user.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-navy-900">
                            {user.name}
                            {user.id === admin.id ? <span className="ms-1 text-[10px] text-pitch-700">(vous)</span> : null}
                          </p>
                          <p className="truncate text-[10px] text-navy-400">{user.email}</p>
                          {user.phone ? <p className="text-[10px] text-navy-400">{user.phone}</p> : null}
                        </div>
                      </div>
                    </TD>
                    <TD>
                      {user.role === "SUPER_ADMIN" ? (
                        <Badge variant="green">{ROLE_LABELS_FR[user.role]}</Badge>
                      ) : (
                        <form action={setUserRoleAction} className="flex items-center gap-1">
                          <input type="hidden" name="userId" value={user.id} />
                          <Select name="role" defaultValue={user.role} className="h-8 w-28 text-[11px]" aria-label={`Rôle de ${user.name}`}>
                            {ROLES.map((value) => (
                              <option key={value} value={value}>
                                {ROLE_LABELS_FR[value]}
                              </option>
                            ))}
                          </Select>
                          <SubmitButton size="sm" variant="ghost" className="h-8 px-2" pendingLabel="…">
                            OK
                          </SubmitButton>
                        </form>
                      )}
                    </TD>
                    <TD className="text-xs text-navy-600">
                      {user.ownerProfile
                        ? `${user.ownerProfile.businessName} · ${user.ownerProfile.status}`
                        : user.staffMemberships[0]
                          ? `Équipe · ${user.staffMemberships[0].owner.businessName}`
                          : "—"}
                    </TD>
                    <TD className="text-end text-xs font-semibold text-navy-800">{user._count.bookings}</TD>
                    <TD className="text-[11px] text-navy-500">
                      {formatInstant(user.createdAt, "Africa/Casablanca", "fr", "d MMM yyyy")}
                      {user.lastLoginAt ? (
                        <span className="block text-[10px] text-navy-400">
                          Vu {formatInstant(user.lastLoginAt, "Africa/Casablanca", "fr", "d MMM HH:mm")}
                        </span>
                      ) : null}
                    </TD>
                    <TD>
                      <Badge variant={user.isActive ? "green" : "red"}>{user.isActive ? "Actif" : "Désactivé"}</Badge>
                    </TD>
                    <TD>
                      <div className="flex items-center justify-end">
                        {user.id === admin.id ? (
                          <span className="text-[10px] text-navy-300">Compte courant</span>
                        ) : (
                          <form action={toggleUserActiveAction}>
                            <input type="hidden" name="userId" value={user.id} />
                            <SubmitButton
                              size="sm"
                              variant={user.isActive ? "outline" : "soft"}
                              className="h-8"
                              pendingLabel="…"
                            >
                              {user.isActive ? "Désactiver" : "Réactiver"}
                            </SubmitButton>
                          </form>
                        )}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-navy-100 px-4 py-3">
            <p className="text-[11px] text-navy-400">
              {total} compte{total > 1 ? "s" : ""} · page {page} / {pages}
            </p>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={buildPage(page - 1)}>Précédent</Link>
                </Button>
              ) : null}
              {page < pages ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={buildPage(page + 1)}>Suivant</Link>
                </Button>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
