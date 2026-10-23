import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/guards";

export const dynamic = "force-dynamic";

function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[";\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function csv(rows: unknown[][]): string {
  return `\uFEFF${rows.map((row) => row.map(cell).join(";")).join("\r\n")}`;
}

function csvResponse(filename: string, body: string) {
  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || !user.ownerId || (user.role !== "OWNER" && user.role !== "STAFF")) {
    return NextResponse.json({ error: "Accès réservé aux gérants." }, { status: 403 });
  }

  const type = new URL(request.url).searchParams.get("type") ?? "bookings";
  const stamp = new Date().toISOString().slice(0, 10);
  const ownerId = user.ownerId;

  if (type === "payments") {
    const payments = await db.payment.findMany({
      where: { booking: { field: { facility: { ownerId } } } },
      include: {
        booking: {
          include: {
            field: { include: { facility: { select: { name: true } } } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });

    const rows: unknown[][] = [
      [
        "Date",
        "Réservation",
        "Client",
        "Établissement",
        "Terrain",
        "Moyen",
        "Prestataire",
        "Statut",
        "Montant",
        "Remboursé",
        "Devise",
        "Référence prestataire",
      ],
      ...payments.map((payment) => [
        payment.createdAt.toISOString(),
        payment.booking.reference,
        payment.booking.customerName,
        payment.booking.field.facility.name,
        payment.booking.field.name,
        payment.method,
        payment.provider,
        payment.status,
        payment.amount.toString(),
        payment.amountRefunded.toString(),
        payment.currency,
        payment.providerRef,
      ]),
    ];

    return csvResponse(`playzone-paiements-${stamp}.csv`, csv(rows));
  }

  if (type === "customers") {
    const groups = await db.booking.groupBy({
      by: ["customerId"],
      where: { field: { facility: { ownerId } } },
      _count: { _all: true },
      _sum: { total: true, amountPaid: true },
      _max: { startsAt: true },
    });
    const customers = groups.length
      ? await db.user.findMany({
          where: { id: { in: groups.map((group) => group.customerId) } },
          select: { id: true, name: true, email: true, phone: true, createdAt: true },
        })
      : [];
    const byId = new Map(customers.map((customer) => [customer.id, customer]));

    const rows: unknown[][] = [
      ["Nom", "E-mail", "Téléphone", "Client depuis", "Réservations", "Montant réservé", "Montant encaissé", "Dernière réservation"],
      ...groups
        .sort((a, b) => Number(b._sum.total ?? 0) - Number(a._sum.total ?? 0))
        .map((group) => {
          const customer = byId.get(group.customerId);
          return [
            customer?.name ?? "Client supprimé",
            customer?.email ?? "",
            customer?.phone ?? "",
            customer?.createdAt.toISOString() ?? "",
            group._count._all,
            group._sum.total?.toString() ?? "0",
            group._sum.amountPaid?.toString() ?? "0",
            group._max.startsAt?.toISOString() ?? "",
          ];
        }),
    ];

    return csvResponse(`playzone-clients-${stamp}.csv`, csv(rows));
  }

  const bookings = await db.booking.findMany({
    where: { field: { facility: { ownerId } } },
    include: {
      field: { include: { facility: { select: { name: true, timezone: true } } } },
    },
    orderBy: { startsAt: "desc" },
    take: 5000,
  });

  const rows: unknown[][] = [
    [
      "Référence",
      "Statut",
      "Source",
      "Début (UTC)",
      "Fin (UTC)",
      "Établissement",
      "Terrain",
      "Client",
      "E-mail",
      "Téléphone",
      "Sous-total",
      "Remise",
      "Total",
      "Encaissé",
      "Reste",
      "Devise",
      "Créée le",
    ],
    ...bookings.map((booking) => [
      booking.reference,
      booking.status,
      booking.source,
      booking.startsAt.toISOString(),
      booking.endsAt.toISOString(),
      booking.field.facility.name,
      booking.field.name,
      booking.customerName,
      booking.customerEmail,
      booking.customerPhone,
      booking.subtotal.toString(),
      booking.discount.toString(),
      booking.total.toString(),
      booking.amountPaid.toString(),
      booking.amountDue.toString(),
      booking.currency,
      booking.createdAt.toISOString(),
    ]),
  ];

  return csvResponse(`playzone-reservations-${stamp}.csv`, csv(rows));
}
