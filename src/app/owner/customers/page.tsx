import type { Metadata } from "next";
import Link from "next/link";
import { Download, Mail, Phone, Search, UserRound, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form-controls";
import { Table, TBody, TD, TH, THead, TR, TableEmpty } from "@/components/ui/table";
import { db } from "@/lib/db";
import { formatInstant } from "@/lib/dates";
import { requireOwner } from "@/lib/guards";
import { formatCents, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Clients" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OwnerCustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, params] = await Promise.all([requireOwner("/owner/customers"), searchParams]);
  const q = single(params.q)?.trim();

  const where = {
    field: { facility: { ownerId: user.ownerId! } },
    ...(q
      ? {
          customer: {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { email: { contains: q, mode: "insensitive" as const } },
              { phone: { contains: q } },
            ],
          },
        }
      : {}),
  };

  const [groups, aggregate] = await Promise.all([
    db.booking.groupBy({
      by: ["customerId"],
      where,
      _count: { _all: true },
      _sum: { total: true, amountPaid: true },
      _max: { startsAt: true },
    }),
    db.booking.aggregate({
      where: { field: { facility: { ownerId: user.ownerId! } }, status: { in: ["CONFIRMED", "COMPLETED"] } },
      _sum: { total: true, amountPaid: true },
      _count: { _all: true },
    }),
  ]);

  const customerIds = groups.map((group) => group.customerId);
  const customers = customerIds.length
    ? await db.user.findMany({
        where: { id: { in: customerIds } },
        select: { id: true, name: true, email: true, phone: true, createdAt: true, image: true },
      })
    : [];
  const customerById = new Map(customers.map((customer) => [customer.id, customer]));

  const rows = groups
    .map((group) => {
      const customer = customerById.get(group.customerId);
      return {
        id: group.customerId,
        name: customer?.name ?? "Client supprimé",
        email: customer?.email ?? "—",
        phone: customer?.phone ?? null,
        memberSince: customer?.createdAt ?? null,
        bookings: group._count._all,
        bookedCents: toCents(group._sum.total),
        paidCents: toCents(group._sum.amountPaid),
        lastBooking: group._max.startsAt,
      };
    })
    .sort((a, b) => b.bookedCents - a.bookedCents);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Relation client"
        title="Clients"
        description="Les joueurs qui ont réservé sur vos terrains, avec leur historique et leur valeur."
        actions={
          <Button asChild variant="outline">
            <Link href="/api/owner/reports/export?type=customers">
              <Download aria-hidden /> Exporter CSV
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Clients uniques"
          value={rows.length}
          hint="au moins une réservation"
          icon={<Users className="size-4" aria-hidden />}
        />
        <StatCard
          label="Réservations confirmées"
          value={aggregate._count._all}
          hint="hors annulations et expirations"
          icon={<UserRound className="size-4" aria-hidden />}
        />
        <StatCard
          label="Chiffre d'affaires réservé"
          value={formatCents(toCents(aggregate._sum.total))}
          hint={`${formatCents(toCents(aggregate._sum.amountPaid))} encaissés`}
        />
      </div>

      <Card>
        <CardContent className="pt-5">
          <form action="/owner/customers" method="get" className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="q" className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-navy-400">
                Rechercher un client
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-400" aria-hidden />
                <Input id="q" name="q" defaultValue={q ?? ""} placeholder="Nom, e-mail ou téléphone…" className="h-10 ps-9" />
              </div>
            </div>
            <Button type="submit" size="sm" className="h-10">
              Rechercher
            </Button>
            {q ? (
              <Button asChild variant="ghost" size="sm" className="h-10">
                <Link href="/owner/customers">Réinitialiser</Link>
              </Button>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">Base clients</CardTitle>
          <Badge variant="outline">{rows.length} client{rows.length > 1 ? "s" : ""}</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<Users className="size-8" aria-hidden />}
                title={q ? "Aucun client trouvé" : "Pas encore de client"}
                description={
                  q
                    ? "Essayez une autre recherche ou réinitialisez le filtre."
                    : "Les clients apparaîtront ici dès la première réservation sur vos terrains."
                }
              />
            </div>
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Client</TH>
                  <TH>Contact</TH>
                  <TH className="text-end">Réservations</TH>
                  <TH className="text-end">Montant réservé</TH>
                  <TH className="text-end">Encaissé</TH>
                  <TH>Dernière réservation</TH>
                </tr>
              </THead>
              <TBody>
                {rows.map((row) => (
                  <TR key={row.id}>
                    <TD>
                      <p className="text-sm font-semibold text-navy-900">{row.name}</p>
                      <p className="text-[10px] text-navy-400">
                        {row.memberSince
                          ? `Membre depuis ${formatInstant(row.memberSince, "Africa/Casablanca", "fr", "MMM yyyy")}`
                          : "Client"}
                      </p>
                    </TD>
                    <TD>
                      <p className="flex items-center gap-1 text-xs text-navy-600">
                        <Mail className="size-3 text-navy-300" aria-hidden /> {row.email}
                      </p>
                      {row.phone ? (
                        <p className="flex items-center gap-1 text-[10px] text-navy-400">
                          <Phone className="size-3" aria-hidden /> {row.phone}
                        </p>
                      ) : null}
                    </TD>
                    <TD className="text-end text-xs font-semibold text-navy-800">{row.bookings}</TD>
                    <TD className="text-end text-xs font-bold text-navy-900">{formatCents(row.bookedCents)}</TD>
                    <TD className="text-end text-xs text-pitch-700">{formatCents(row.paidCents)}</TD>
                    <TD className="text-xs text-navy-500">
                      {row.lastBooking
                        ? formatInstant(row.lastBooking, "Africa/Casablanca", "fr", "d MMM yyyy · HH:mm")
                        : "—"}
                    </TD>
                  </TR>
                ))}
                {rows.length === 0 ? <TableEmpty colSpan={6}>Aucun client.</TableEmpty> : null}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
