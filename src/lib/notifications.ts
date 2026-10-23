import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { formatInstantTime, formatDateKey } from "@/lib/dates";
import { sendEmail } from "@/lib/email";

export const NOTIFICATION_TEMPLATES = {
  confirmed: (reference: string, date: string, time: string, field: string) => ({
    title: "Réservation confirmée",
    body: `Votre réservation ${reference} au ${field} est confirmée pour le ${date} à ${time}.`,
  }),
  pending: (reference: string, date: string, time: string, field: string) => ({
    title: "Réservation en attente de paiement",
    body: `Votre créneau ${reference} au ${field} du ${date} à ${time} est réservé temporairement.`,
  }),
  cancelled: (reference: string) => ({
    title: "Réservation annulée",
    body: `La réservation ${reference} a été annulée.`,
  }),
  expired: (reference: string) => ({
    title: "Réservation expirée",
    body: `Le délai de paiement pour la réservation ${reference} est dépassé. Le créneau a été libéré.`,
  }),
};

/**
 * Sends the booking e-mail and persists the delivery outcome. Called after the
 * database transaction commits. Failures never roll back a booking.
 */
export async function sendBookingEmail(
  bookingId: string,
  kind: "confirmed" | "pending" | "cancelled" | "expired",
): Promise<void> {
  try {
    const booking = await db.booking.findUnique({
      where: { id: bookingId },
      include: {
        field: { include: { facility: { select: { name: true, timezone: true, currency: true } } } },
        customer: { select: { email: true, name: true } },
      },
    });
    if (!booking) return;

    const timezone = booking.field.facility.timezone;
    const date = formatDateKey(booking.startsAt.toISOString().slice(0, 10), "fr");
    const time = formatInstantTime(booking.startsAt, timezone);
    const reference = booking.reference;

    const subjectByKind = {
      confirmed: `Réservation confirmée — ${reference}`,
      pending: `Complétez votre paiement — ${reference}`,
      cancelled: `Réservation annulée — ${reference}`,
      expired: `Créneau libéré — ${reference}`,
    } as const;

    const bodyByKind = {
      confirmed: `<p>Bonjour ${booking.customerName},</p><p>Votre réservation <strong>${reference}</strong> au <strong>${booking.field.facility.name}</strong> est confirmée.</p><p><strong>${date} à ${time}</strong><br/>Montant : ${formatMoney(booking.total, booking.currency)}</p>`,
      pending: `<p>Bonjour ${booking.customerName},</p><p>Votre créneau <strong>${reference}</strong> est réservé temporairement. Finalisez le paiement depuis votre espace PlayZone.</p>`,
      cancelled: `<p>Bonjour ${booking.customerName},</p><p>La réservation <strong>${reference}</strong> a été annulée.</p>`,
      expired: `<p>Bonjour ${booking.customerName},</p><p>Le délai de paiement de la réservation <strong>${reference}</strong> est dépassé. Le créneau est de nouveau disponible.</p>`,
    } as const;

    const result = await sendEmail({
      to: booking.customer.email,
      subject: subjectByKind[kind],
      html: bodyByKind[kind],
    });

    await db.notification.create({
      data: {
        userId: booking.customerId,
        bookingId: booking.id,
        channel: "EMAIL",
        status: result.status === "SENT" ? "SENT" : result.status === "SKIPPED" ? "SKIPPED" : "FAILED",
        title: subjectByKind[kind],
        body: `${formatMoney(booking.total, booking.currency)} · ${date} ${time}`,
        sentAt: result.status === "SENT" ? new Date() : null,
      },
    });
  } catch (error) {
    console.error("[notifications] booking email failed", error);
  }
}

export async function notifyOwnerNewBooking(bookingId: string): Promise<void> {
  try {
    const booking = await db.booking.findUnique({
      where: { id: bookingId },
      include: {
        field: {
          include: {
            facility: { include: { owner: { include: { user: { select: { id: true, email: true } } } } } },
          },
        },
        customer: { select: { name: true } },
      },
    });
    if (!booking) return;

    const ownerUser = booking.field.facility.owner.user;
    await db.notification.create({
      data: {
        userId: ownerUser.id,
        bookingId: booking.id,
        channel: "IN_APP",
        status: "SENT",
        title: "Nouvelle réservation",
        body: `${booking.customer.name} a réservé ${booking.field.name} — ${booking.reference}.`,
        sentAt: new Date(),
      },
    });

    if (booking.field.facility.owner.user.email) {
      await sendEmail({
        to: ownerUser.email,
        subject: `Nouvelle réservation — ${booking.reference}`,
        html: `<p>Nouvelle réservation de <strong>${booking.customer.name}</strong> sur ${booking.field.name}.</p><p>Référence : ${booking.reference}<br/>Montant : ${formatMoney(booking.total, booking.currency)}</p>`,
      });
    }
  } catch (error) {
    console.error("[notifications] owner notification failed", error);
  }
}

export async function createInAppNotification(
  tx: Prisma.TransactionClient,
  input: { userId: string; bookingId?: string; title: string; body: string },
) {
  await tx.notification.create({
    data: {
      userId: input.userId,
      bookingId: input.bookingId,
      channel: "IN_APP",
      status: "SENT",
      title: input.title,
      body: input.body,
      sentAt: new Date(),
    },
  });
}

/** Utility used by owner/admin dashboards. */
export async function unreadNotificationCount(userId: string): Promise<number> {
  return db.notification.count({ where: { userId, readAt: null, channel: "IN_APP" } });
}

export function bookingTotalLabel(total: unknown, currency: string) {
  return formatMoney(total as never, currency);
}
