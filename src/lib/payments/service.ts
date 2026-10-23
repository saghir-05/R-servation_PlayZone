import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getPaymentAdapter, type PaymentMethodLike } from "@/lib/payments/provider";
import { applyCouponRelease } from "@/lib/booking/coupon-helpers";
import { writeAudit } from "@/lib/audit";
import type { CurrentUser } from "@/lib/guards";
import {
  ForbiddenError,
  NotFoundError,
  PaymentError,
  ValidationError,
} from "@/lib/errors";
import { fromCentsString, percentOf, toCents } from "@/lib/money";
import { sendBookingEmail, notifyOwnerNewBooking } from "@/lib/notifications";
import { generateIdempotencyKey } from "@/lib/reference";

type Tx = Prisma.TransactionClient;

const bookingInclude = {
  field: {
    include: {
      facility: {
        include: {
          owner: { select: { id: true, userId: true, commissionRate: true, businessName: true } },
        },
      },
    },
  },
  payments: true,
} satisfies Prisma.BookingInclude;

async function netAmountPaid(tx: Tx, bookingId: string): Promise<number> {
  const [payments, refunds] = await Promise.all([
    tx.payment.aggregate({
      where: { bookingId, status: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] } },
      _sum: { amount: true },
    }),
    tx.refund.aggregate({
      where: { bookingId, status: { in: ["REQUESTED", "APPROVED", "PROCESSED"] } },
      _sum: { amount: true },
    }),
  ]);

  return Math.max(0, toCents(payments._sum.amount) - toCents(refunds._sum.amount));
}

async function refreshBookingBalances(tx: Tx, bookingId: string, totalCents: number) {
  const net = await netAmountPaid(tx, bookingId);
  await tx.booking.update({
    where: { id: bookingId },
    data: {
      amountPaid: fromCentsString(Math.min(net, totalCents)),
      amountDue: fromCentsString(Math.max(0, totalCents - net)),
    },
  });
  return net;
}

async function adjustCommission(tx: Tx, bookingId: string, netPaidCents: number, bookingTotalCents: number) {
  const commission = await tx.commission.findUnique({ where: { bookingId } });
  if (!commission) return;

  if (netPaidCents <= 0) {
    await tx.commission.delete({ where: { bookingId } });
    return;
  }

  const rate = Number(commission.rate);
  const base = Math.min(netPaidCents, bookingTotalCents);
  await tx.commission.update({
    where: { bookingId },
    data: { amount: fromCentsString(percentOf(base, rate)) },
  });
}

function metadata(value: Prisma.InputJsonObject): Prisma.InputJsonValue {
  return value;
}

/**
 * Idempotent core of payment confirmation. Safe to call twice: an already-paid
 * payment returns without creating a second commission or notification.
 */
export async function applyPaymentSuccess(
  tx: Tx,
  params: {
    bookingId: string;
    paymentId?: string | null;
    providerRef?: string | null;
    amountCents?: number | null;
    now?: Date;
  },
) {
  const now = params.now ?? new Date();
  const booking = await tx.booking.findUnique({
    where: { id: params.bookingId },
    include: bookingInclude,
  });

  if (!booking) throw new NotFoundError("Réservation introuvable.");

  let payment = params.paymentId
    ? await tx.payment.findFirst({ where: { id: params.paymentId, bookingId: booking.id } })
    : null;

  if (!payment) {
    payment = await tx.payment.findFirst({
      where: {
        bookingId: booking.id,
        status: { in: ["PENDING", "AUTHORIZED"] },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  if (!payment) {
    if (booking.status === "CONFIRMED" || booking.status === "COMPLETED") {
      return { booking, alreadyConfirmed: true, refundId: null as string | null };
    }
    throw new NotFoundError("Paiement introuvable pour cette réservation.");
  }

  if (payment.status === "PAID") {
    return { booking, alreadyConfirmed: booking.status !== "PENDING", refundId: null as string | null };
  }

  if (params.amountCents != null) {
    const expected = toCents(payment.amount);
    // Allow a one-cent tolerance for currency rounding by providers.
    if (Math.abs(expected - params.amountCents) > 1) {
      throw new PaymentError("Le montant reçu ne correspond pas à la réservation.");
    }
  }

  await tx.payment.update({
    where: { id: payment.id },
    data: {
      status: "PAID",
      paidAt: now,
      providerRef: params.providerRef ?? payment.providerRef,
      failureReason: null,
    },
  });

  // Money can arrive after a hold expired or a cancellation. Never confirm the
  // booking; record the payment and open a refund request instead.
  if (booking.status === "CANCELLED" || booking.status === "EXPIRED") {
    const refund = await tx.refund.create({
      data: {
        paymentId: payment.id,
        bookingId: booking.id,
        amount: payment.amount,
        currency: payment.currency,
        status: "REQUESTED",
        reason: "Paiement reçu après annulation ou expiration du créneau.",
      },
    });
    return { booking, alreadyConfirmed: false, refundId: refund.id };
  }

  if (payment.method !== "CASH") {
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "CONFIRMED",
        confirmedAt: booking.confirmedAt ?? now,
        holdExpiresAt: null,
      },
    });
  } else {
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "CONFIRMED",
        confirmedAt: booking.confirmedAt ?? now,
        holdExpiresAt: null,
      },
    });
  }

  await tx.bookingHold.updateMany({
    where: { bookingId: booking.id, releasedAt: null },
    data: { releasedAt: now },
  });

  const totalCents = toCents(booking.total);
  const netPaid = await refreshBookingBalances(tx, booking.id, totalCents);

  await adjustCommission(tx, booking.id, netPaid, totalCents);

  if (netPaid > 0) {
    const existingCommission = await tx.commission.findUnique({ where: { bookingId: booking.id } });
    if (!existingCommission) {
      const rate = Number(booking.field.facility.owner.commissionRate);
      await tx.commission.create({
        data: {
          bookingId: booking.id,
          ownerId: booking.field.facility.ownerId,
          amount: fromCentsString(percentOf(Math.min(netPaid, totalCents), rate)),
          currency: booking.currency,
          rate: booking.field.facility.owner.commissionRate,
        },
      });
    }
  }

  const refreshed = await tx.booking.findUniqueOrThrow({ where: { id: booking.id } });

  await tx.notification.create({
    data: {
      userId: booking.customerId,
      bookingId: booking.id,
      channel: "IN_APP",
      status: "SENT",
      title: "Paiement confirmé",
      body: `Votre réservation ${booking.reference} est confirmée. Référence de paiement : ${payment.providerRef ?? payment.id}.`,
      sentAt: now,
    },
  });

  await writeAudit(tx, {
    action: "PAYMENT_PAID",
    entityType: "Payment",
    entityId: payment.id,
    actorEmail: booking.customerEmail,
    metadata: {
      bookingId: booking.id,
      bookingReference: booking.reference,
      amountCents: toCents(payment.amount),
      provider: payment.provider,
      simulated: booking.payments.find((row) => row.id === payment.id)?.provider === "SIMULATED",
    },
  });

  return { booking: refreshed, alreadyConfirmed: false, refundId: null as string | null };
}

/** Public entry point: transaction + post-commit notifications. */
export async function markPaymentPaid(params: {
  bookingId: string;
  paymentId?: string | null;
  providerRef?: string | null;
  amountCents?: number | null;
  now?: Date;
}) {
  const result = await db.$transaction((tx) => applyPaymentSuccess(tx, params));

  if (!result.alreadyConfirmed) {
    void sendBookingEmail(result.booking.id, "confirmed");
    void notifyOwnerNewBooking(result.booking.id);
  }

  if (result.refundId) {
    await finalizeRefund(result.refundId, { email: "system" });
  }

  return result;
}

export async function markPaymentFailed(params: {
  bookingId: string;
  paymentId?: string | null;
  reason: string;
}) {
  return db.$transaction(async (tx) => {
    const payment = params.paymentId
      ? await tx.payment.findFirst({
          where: { id: params.paymentId, bookingId: params.bookingId },
        })
      : await tx.payment.findFirst({
          where: { bookingId: params.bookingId, status: { in: ["PENDING", "AUTHORIZED"] } },
          orderBy: { createdAt: "desc" },
        });

    if (!payment) return null;

    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED", failureReason: params.reason.slice(0, 300) },
    });

    const booking = await tx.booking.findUnique({ where: { id: params.bookingId } });
    if (booking && booking.status === "PENDING") {
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancellationReason: "Paiement refusé",
          holdExpiresAt: null,
        },
      });
      await tx.bookingHold.updateMany({
        where: { bookingId: booking.id, releasedAt: null },
        data: { releasedAt: new Date() },
      });
      await applyCouponRelease(tx, booking.id);
    }

    return payment;
  });
}

async function findPaymentForEvent(event: {
  bookingId: string | null;
  providerRef: string | null;
}) {
  if (event.bookingId) {
    const byBooking = await db.payment.findFirst({
      where: { bookingId: event.bookingId },
      orderBy: { createdAt: "desc" },
    });
    if (byBooking) return byBooking;
  }
  if (event.providerRef) {
    const byRef = await db.payment.findFirst({ where: { providerRef: event.providerRef } });
    if (byRef) return byRef;
  }
  return null;
}

/**
 * Verified, deduplicated webhook processing. The unique (provider,eventId)
 * index makes duplicate deliveries safe.
 */
export async function processPaymentWebhook(
  providerId: string,
  rawBody: string,
  headers: Headers,
) {
  const adapter = getPaymentAdapter(providerId);
  const event = await adapter.verifyWebhook(rawBody, headers);

  const existing = await db.webhookEvent.findUnique({
    where: { provider_eventId: { provider: adapter.id, eventId: event.eventId } },
  });

  if (existing?.processedAt) {
    return { duplicate: true, event };
  }

  if (!existing) {
    await db.webhookEvent.create({
      data: {
        provider: adapter.id,
        eventId: event.eventId,
        type: event.type,
        payload: metadata(JSON.parse(JSON.stringify(event)) as Prisma.InputJsonObject),
      },
    });
  }

  try {
    if (event.type === "payment.paid") {
      const payment = await findPaymentForEvent(event);
      if (!payment) throw new PaymentError("Paiement inconnu pour ce webhook.");
      if (payment.status === "PAID") {
        // Already processed through another channel.
      } else {
        await markPaymentPaid({
          bookingId: payment.bookingId,
          paymentId: payment.id,
          providerRef: event.providerRef,
          amountCents: event.amountCents,
        });
      }
    } else if (event.type === "payment.failed") {
      const payment = await findPaymentForEvent(event);
      if (payment) {
        await markPaymentFailed({
          bookingId: payment.bookingId,
          paymentId: payment.id,
          reason: "Paiement refusé par le prestataire",
        });
      }
    } else if (event.type === "refund.processed" && event.providerRef) {
      const refund = await db.refund.findFirst({ where: { providerRef: event.providerRef } });
      if (refund && refund.status !== "PROCESSED") {
        await db.refund.update({
          where: { id: refund.id },
          data: { status: "PROCESSED", processedAt: new Date() },
        });
      }
    }

    await db.webhookEvent.update({
      where: { provider_eventId: { provider: adapter.id, eventId: event.eventId } },
      data: { processedAt: new Date() },
    });

    return { duplicate: false, event };
  } catch (error) {
    // Leave processedAt null so the provider's retry can complete the work.
    console.error("[payments] webhook processing failed", error);
    throw error;
  }
}

/**
 * Finalizes a refund row. Simulated/cash refunds complete immediately; Stripe
 * refunds call the provider. Used by cancellations, admin actions and payments
 * received after cancellation.
 */
export async function finalizeRefund(
  refundId: string,
  actor?: { id?: string | null; email?: string | null },
) {
  const refund = await db.refund.findUnique({
    where: { id: refundId },
    include: {
      payment: true,
      booking: { include: { field: { include: { facility: true } }, customer: true } },
    },
  });
  if (!refund) throw new NotFoundError("Remboursement introuvable.");
  if (refund.status === "PROCESSED") return refund;

  const amountCents = toCents(refund.amount);
  let providerRef: string | null = null;
  let status: "PROCESSED" | "FAILED" | "REQUESTED" = "PROCESSED";

  if (
    refund.payment.provider === "STRIPE" &&
    refund.payment.method !== "CASH" &&
    refund.payment.providerRef
  ) {
    try {
      const adapter = getPaymentAdapter("stripe");
      const result = await adapter.refund({
        providerRef: refund.payment.providerRef,
        amountCents,
        currency: refund.currency,
        reason: refund.reason ?? undefined,
        idempotencyKey: generateIdempotencyKey("refund"),
      });
      providerRef = result.providerRef;
      status = result.status === "FAILED" ? "FAILED" : "PROCESSED";
    } catch (error) {
      status = "FAILED";
      console.error("[payments] refund failed", error);
    }
  } else {
    providerRef = `manual_refund_${refund.id.slice(0, 12)}`;
  }

  return db.$transaction(async (tx) => {
    const updated = await tx.refund.update({
      where: { id: refund.id },
      data: { status, providerRef, processedAt: status === "PROCESSED" ? new Date() : null },
    });

    if (status === "PROCESSED") {
      const refundedTotal =
        toCents(
          (
            await tx.refund.aggregate({
              where: { paymentId: refund.paymentId, status: "PROCESSED" },
              _sum: { amount: true },
            })
          )._sum.amount,
        ) || amountCents;

      await tx.payment.update({
        where: { id: refund.paymentId },
        data: {
          amountRefunded: fromCentsString(refundedTotal),
          status:
            refundedTotal >= toCents(refund.payment.amount) ? "REFUNDED" : "PARTIALLY_REFUNDED",
        },
      });

      const net = await refreshBookingBalances(tx, refund.bookingId, toCents(refund.booking.total));
      await adjustCommission(tx, refund.bookingId, net, toCents(refund.booking.total));

      await tx.notification.create({
        data: {
          userId: refund.booking.customerId,
          bookingId: refund.bookingId,
          channel: "IN_APP",
          status: "SENT",
          title: "Remboursement traité",
          body: `Un remboursement de ${fromCentsString(amountCents)} ${refund.currency} a été traité pour la réservation ${refund.booking.reference}.`,
          sentAt: new Date(),
        },
      });

      await writeAudit(tx, {
        actorId: actor?.id ?? null,
        actorEmail: actor?.email ?? null,
        action: "REFUND_PROCESSED",
        entityType: "Refund",
        entityId: refund.id,
        metadata: {
          bookingId: refund.bookingId,
          amountCents,
          currency: refund.currency,
          providerRef,
        },
      });
    }

    return updated;
  });
}

export async function recordManualPayment(
  params: {
    bookingId: string;
    amount: number;
    method: PaymentMethodLike;
    reference?: string | null;
  },
  actor: CurrentUser,
) {
  const booking = await db.booking.findUnique({
    where: { id: params.bookingId },
    include: bookingInclude,
  });
  if (!booking) throw new NotFoundError("Réservation introuvable.");

  const isOwner = actor.ownerId && booking.field.facility.ownerId === actor.ownerId;
  if (actor.role !== "SUPER_ADMIN" && !isOwner) {
    throw new ForbiddenError("Vous ne pouvez pas encaisser cette réservation.");
  }
  if (booking.status === "CANCELLED" || booking.status === "EXPIRED") {
    throw new ValidationError("Impossible d'encaisser une réservation annulée.");
  }

  const amountCents = Math.round(params.amount * 100);
  if (amountCents <= 0) throw new ValidationError("Montant invalide.");

  const payment = await db.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        bookingId: booking.id,
        provider: "SIMULATED",
        method: params.method,
        status: "PENDING",
        amount: fromCentsString(amountCents),
        currency: booking.currency,
        providerRef: params.reference?.trim() || `manual_${generateIdempotencyKey("pay")}`,
        metadata: metadata({
          manual: true,
          recordedBy: actor.email,
          simulated: false,
          note: "Encaissement enregistré manuellement (espèces / virement / terminal).",
        }),
      },
    });

    await applyPaymentSuccess(tx, {
      bookingId: booking.id,
      paymentId: created.id,
      providerRef: created.providerRef,
      amountCents,
    });

    await writeAudit(tx, {
      actorId: actor.id,
      actorEmail: actor.email,
      action: "PAYMENT_RECORDED",
      entityType: "Booking",
      entityId: booking.id,
      metadata: { amountCents, method: params.method },
    });

    return created;
  });

  return payment;
}

export async function refundPayment(
  params: { paymentId: string; amount: number; reason: string },
  actor: CurrentUser,
) {
  const payment = await db.payment.findUnique({
    where: { id: params.paymentId },
    include: {
      booking: { include: { field: { include: { facility: true } }, customer: true } },
    },
  });
  if (!payment) throw new NotFoundError("Paiement introuvable.");

  const isOwner = actor.ownerId && payment.booking.field.facility.ownerId === actor.ownerId;
  if (actor.role !== "SUPER_ADMIN" && !isOwner) {
    throw new ForbiddenError("Vous ne pouvez pas rembourser ce paiement.");
  }

  const amountCents = Math.round(params.amount * 100);
  const remaining = toCents(payment.amount) - toCents(payment.amountRefunded);
  if (amountCents <= 0 || amountCents > remaining) {
    throw new ValidationError("Le montant du remboursement dépasse le solde remboursable.");
  }
  if (payment.status === "PENDING" || payment.status === "FAILED") {
    throw new ValidationError("Ce paiement n'a pas été encaissé.");
  }

  const refund = await db.$transaction(async (tx) => {
    const created = await tx.refund.create({
      data: {
        paymentId: payment.id,
        bookingId: payment.bookingId,
        amount: fromCentsString(amountCents),
        currency: payment.currency,
        status: "REQUESTED",
        reason: params.reason,
        requestedById: actor.id,
      },
    });

    await writeAudit(tx, {
      actorId: actor.id,
      actorEmail: actor.email,
      action: "REFUND_REQUESTED",
      entityType: "Refund",
      entityId: created.id,
      metadata: { bookingId: payment.bookingId, amountCents },
    });

    return created;
  });

  return finalizeRefund(refund.id, { id: actor.id, email: actor.email });
}
