import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/guards";
import { db } from "@/lib/db";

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
  if (!user || user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Accès réservé aux administrateurs." }, { status: 403 });
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "bookings";
  const stamp = new Date().toISOString().slice(0, 10);

  if (type === "audit") {
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
    const entity = url.searchParams.get("entity") ?? "";
    const actor = url.searchParams.get("actor") ?? "";

    const logs = await db.auditLog.findMany({
      where: {
        ...(q
          ? {
              OR: [
                { action: { contains: q, mode: "insensitive" as const } },
                { entityId: { contains: q, mode: "insensitive" as const } },
                { actorEmail: { contains: q, mode: "insensitive" as const } },
              ],
            }
          : {}),
        ...(entity ? { entityType: entity } : {}),
        ...(actor ? { actorEmail: actor } : {}),
      },
      include: { actor: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 10000,
    });

    const rows: unknown[][] = [
      ["Date (UTC)", "Action", "Entité", "Identifiant", "Auteur", "E-mail", "Métadonnées"],
      ...logs.map((log) => [
        log.createdAt.toISOString(),
        log.action,
        log.entityType,
        log.entityId ?? "",
        log.actor?.name ?? "Système",
        log.actorEmail ?? log.actor?.email ?? "",
        log.metadata ? JSON.stringify(log.metadata) : "",
      ]),
    ];

    return csvResponse(`playzone-audit-${stamp}.csv`, csv(rows));
  }

  if (type === "payments") {
    const payments = await db.payment.findMany({
      include: {
        booking: {
          include: {
            field: { include: { facility: { select: { name: true, owner: { select: { businessName: true } } } } } },
          },
        },
        refunds: { select: { amount: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 10000,
    });

    const rows: unknown[][] = [
      [
        "Date (UTC)",
        "Réservation",
        "Client",
        "Établissement",
        "Gérant",
        "Terrain",
        "Moyen",
        "Prestataire",
        "Statut",
        "Montant",
        "Remboursé",
        "Remboursements en cours",
        "Devise",
        "Référence prestataire",
      ],
      ...payments.map((payment) => [
        payment.createdAt.toISOString(),
        payment.booking.reference,
        payment.booking.customerName,
        payment.booking.field.facility.name,
        payment.booking.field.facility.owner.businessName,
        payment.booking.field.name,
        payment.method,
        payment.provider,
        payment.status,
        payment.amount.toString(),
        payment.amountRefunded.toString(),
        payment.refunds
          .filter((refund) => refund.status === "REQUESTED" || refund.status === "APPROVED")
          .reduce((total, refund) => total + Number(refund.amount), 0)
          .toFixed(2),
        payment.currency,
        payment.providerRef ?? "",
      ]),
    ];

    return csvResponse(`playzone-paiements-${stamp}.csv`, csv(rows));
  }

  if (type === "customers") {
    const groups = await db.booking.groupBy({
      by: ["customerId"],
      _count: { _all: true },
      _sum: { total: true, amountPaid: true },
      _max: { startsAt: true },
    });
    const customers = groups.length
      ? await db.user.findMany({
          where: { id: { in: groups.map((group) => group.customerId) } },
          select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true, isActive: true },
        })
      : [];
    const byId = new Map(customers.map((customer) => [customer.id, customer]));

    const rows: unknown[][] = [
      [
        "Nom",
        "E-mail",
        "Téléphone",
        "Rôle",
        "Actif",
        "Client depuis",
        "Réservations",
        "Montant réservé",
        "Montant encaissé",
        "Dernière réservation",
      ],
      ...groups
        .sort((a, b) => Number(b._sum.total ?? 0) - Number(a._sum.total ?? 0))
        .map((group) => {
          const customer = byId.get(group.customerId);
          return [
            customer?.name ?? "Client supprimé",
            customer?.email ?? "",
            customer?.phone ?? "",
            customer?.role ?? "",
            customer ? (customer.isActive ? "Oui" : "Non") : "",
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

  if (type === "owners") {
    const owners = await db.ownerProfile.findMany({
      include: {
        user: { select: { name: true, email: true, isActive: true } },
        _count: { select: { facilities: true, coupons: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 10000,
    });
    const commissions = await db.commission.groupBy({
      by: ["ownerId", "status"],
      _sum: { amount: true },
    });

    const rows: unknown[][] = [
      [
        "Nom commercial",
        "Responsable",
        "E-mail",
        "Ville",
        "Téléphone",
        "Statut",
        "Commission (%)",
        "Établissements",
        "Vérifié le",
        "Commissions payées",
        "Commissions dues",
        "Compte actif",
      ],
      ...owners.map((owner) => {
        const paid = commissions.find((row) => row.ownerId === owner.id && row.status === "PAID");
        const due = commissions
          .filter((row) => row.ownerId === owner.id && row.status !== "PAID")
          .reduce((total, row) => total + Number(row._sum.amount ?? 0), 0);
        return [
          owner.businessName,
          owner.user.name,
          owner.user.email,
          owner.city ?? "",
          owner.phone ?? "",
          owner.status,
          owner.commissionRate.toString(),
          owner._count.facilities,
          owner.verifiedAt?.toISOString() ?? "",
          paid?._sum.amount?.toString() ?? "0",
          due.toFixed(2),
          owner.user.isActive ? "Oui" : "Non",
        ];
      }),
    ];

    return csvResponse(`playzone-gerants-${stamp}.csv`, csv(rows));
  }

  const bookings = await db.booking.findMany({
    include: {
      field: { include: { facility: { select: { name: true, timezone: true, owner: { select: { businessName: true } } } } } },
      coupon: { select: { code: true } },
    },
    orderBy: { startsAt: "desc" },
    take: 10000,
  });

  const rows: unknown[][] = [
    [
      "Référence",
      "Statut",
      "Source",
      "Début (UTC)",
      "Fin (UTC)",
      "Établissement",
      "Gérant",
      "Terrain",
      "Client",
      "E-mail",
      "Téléphone",
      "Sous-total",
      "Remise",
      "Code",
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
      booking.field.facility.owner.businessName,
      booking.field.name,
      booking.customerName,
      booking.customerEmail,
      booking.customerPhone,
      booking.subtotal.toString(),
      booking.discount.toString(),
      booking.coupon?.code ?? "",
      booking.total.toString(),
      booking.amountPaid.toString(),
      booking.amountDue.toString(),
      booking.currency,
      booking.createdAt.toISOString(),
    ]),
  ];

  return csvResponse(`playzone-reservations-${stamp}.csv`, csv(rows));
}
