import { randomUUID } from "node:crypto";
import { Prisma, type BookingStatus } from "@prisma/client";
import type { z } from "zod";
import { db } from "@/lib/db";
import {
  cancelBookingSchema,
  createBookingSchema,
  manualBookingSchema,
} from "@/lib/validation/schemas";
import {
  computeDayAvailability,
  loadBookableField,
  priceBreakdownJson,
  quoteBooking,
} from "@/lib/booking/context";
import { applyCouponRelease, applyCouponUsage } from "@/lib/booking/coupon-helpers";
import { writeAudit } from "@/lib/audit";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PaymentError,
  ValidationError,
  isOverlapError,
} from "@/lib/errors";
import type { CurrentUser } from "@/lib/guards";
import { hashPassword } from "@/lib/password";
import { generateBookingReference } from "@/lib/reference";
import { getPaymentAdapter } from "@/lib/payments/provider";
import { finalizeRefund, markPaymentFailed, markPaymentPaid } from "@/lib/payments/service";
import {
  notifyOwnerNewBooking,
  sendBookingEmail,
} from "@/lib/notifications";
import { getNumericSetting, SETTING_KEYS } from "@/lib/settings";
import { fromCentsString, percentOf, toCents } from "@/lib/money";
import { rateLimit } from "@/lib/rate-limit";
import {
  formatInstant,
  formatInstantTime,
  shiftDateKey,
  timeToMinutes,
  zonedMinutesToUtc,
} from "@/lib/dates";

function parseOrThrow<T extends z.ZodTypeAny>(schema: T, raw: unknown): z.infer<T> {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".") || "form";
      fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
    }
    throw new ValidationError("Vérifiez les informations saisies.", fieldErrors);
  }
  return result.data;
}

async function expireHoldsForField(
  tx: Prisma.TransactionClient,
  fieldId: string,
  now: Date,
): Promise<number> {
  const stale = await tx.booking.findMany({
    where: {
      fieldId,
      status: "PENDING",
      OR: [{ holdExpiresAt: { lt: now } }, { hold: { expiresAt: { lt: now } } }],
    },
    select: { id: true },
  });

  if (stale.length === 0) return 0;
  const ids = stale.map((row) => row.id);

  await tx.booking.updateMany({
    where: { id: { in: ids }, status: "PENDING" },
    data: { status: "EXPIRED", holdExpiresAt: null },
  });
  await tx.bookingHold.updateMany({
    where: { bookingId: { in: ids }, releasedAt: null },
    data: { releasedAt: now },
  });
  await tx.payment.updateMany({
    where: { bookingId: { in: ids }, status: "PENDING" },
    data: { status: "FAILED", failureReason: "Délai de paiement dépassé" },
  });

  for (const id of ids) await applyCouponRelease(tx, id);
  return ids.length;
}

export type CreateBookingResult = {
  bookingId: string;
  reference: string;
  status: BookingStatus;
  paymentId: string | null;
  amountDueCents: number;
  checkoutUrl: string | null;
  simulated: boolean;
};

/**
 * The single entry point for online bookings.
 *
 * Security properties:
 * - price and availability are recomputed from database rows;
 * - a PostgreSQL advisory lock serializes writes for the field;
 * - overlapping writes are also rejected by a database trigger;
 * - holds expire and release capacity;
 * - coupons are evaluated server-side inside the transaction.
 */
export async function createBooking(raw: unknown, actor: CurrentUser): Promise<CreateBookingResult> {
  const input = parseOrThrow(createBookingSchema, raw);

  const limiter = rateLimit(`booking:${actor.id}`, 8, 10 * 60_000);
  if (!limiter.allowed) {
    throw new ConflictError("Trop de tentatives de réservation. Réessayez dans quelques minutes.");
  }

  const holdMinutes = await getNumericSetting(SETTING_KEYS.holdMinutes, 15);
  const startMinute = timeToMinutes(input.startTime);

  let txResult:
    | {
        bookingId: string;
        reference: string;
        payNowCents: number;
        totalCents: number;
        currency: string;
        paymentId: string;
        confirmedImmediately: boolean;
        simulated: boolean;
      }
    | undefined;

  let lastError: unknown;

  for (let attempt = 0; attempt < 3 && !txResult; attempt += 1) {
    try {
      txResult = await db.$transaction(
        async (tx) => {
          // `pg_advisory_xact_lock` returns void, which Prisma's $queryRaw
          // cannot deserialize. Cast it to text so the row is readable.
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${input.fieldId}))::text AS lock`;

          const now = new Date();
          await expireHoldsForField(tx, input.fieldId, now);

          const quote = await quoteBooking({
            fieldId: input.fieldId,
            dateKey: input.date,
            startMinute,
            durationMinutes: input.durationMinutes,
            couponCode: input.couponCode,
            userId: actor.id,
            client: tx,
            now,
          });

          const field = quote.field;
          const isVenue = input.paymentMethod === "VENUE";

          if (isVenue && !field.facility.allowPayAtVenue) {
            throw new ValidationError("Le paiement sur place n'est pas autorisé pour ce terrain.");
          }

          const totalCents = quote.totalCents;
          const depositPercent = field.facility.depositPercent;
          const depositRequiredOnline =
            depositPercent > 0 && (field.facility.requireDepositOnline || isVenue);

          let payNowCents = 0;
          if (totalCents > 0) {
            if (!isVenue) {
              payNowCents = depositRequiredOnline
                ? Math.max(1, percentOf(totalCents, depositPercent))
                : totalCents;
            } else if (depositRequiredOnline) {
              payNowCents = Math.max(1, percentOf(totalCents, depositPercent));
            }
          }

          const confirmedImmediately = payNowCents === 0;
          const reference = generateBookingReference();
          const holdExpiresAt = confirmedImmediately
            ? null
            : new Date(now.getTime() + holdMinutes * 60_000);

          const booking = await tx.booking.create({
            data: {
              reference,
              fieldId: field.id,
              customerId: actor.id,
              status: confirmedImmediately ? "CONFIRMED" : "PENDING",
              source: "ONLINE",
              startsAt: quote.slot.startsAt,
              endsAt: quote.slot.endsAt,
              durationMinutes: quote.slot.endMinute - quote.slot.startMinute,
              slotMinutes: field.slotMinutes,
              currency: quote.currency,
              subtotal: fromCentsString(quote.subtotalCents),
              discount: fromCentsString(quote.discountCents),
              total: fromCentsString(totalCents),
              amountPaid: "0",
              amountDue: fromCentsString(totalCents),
              customerName: input.customerName,
              customerEmail: input.customerEmail,
              customerPhone: input.customerPhone,
              notes: input.notes ?? null,
              priceBreakdown: priceBreakdownJson(quote),
              holdExpiresAt,
              confirmedAt: confirmedImmediately ? now : null,
              couponId: quote.coupon?.id ?? null,
            },
          });

          if (!confirmedImmediately) {
            await tx.bookingHold.create({
              data: {
                bookingId: booking.id,
                fieldId: field.id,
                startsAt: quote.slot.startsAt,
                endsAt: quote.slot.endsAt,
                expiresAt: holdExpiresAt!,
              },
            });
          }

          if (quote.coupon) {
            await applyCouponUsage(tx, {
              couponId: quote.coupon.id,
              userId: actor.id,
              bookingId: booking.id,
            });
          }

          const isSimulation =
            getPaymentAdapter().id === "simulated" &&
            (payNowCents > 0 || totalCents === 0);

          const payment = await tx.payment.create({
            data: {
              bookingId: booking.id,
              provider: isSimulation ? "SIMULATED" : isVenue && payNowCents === 0 ? "SIMULATED" : "STRIPE",
              method: isVenue && payNowCents === 0 ? "CASH" : "CARD",
              status: totalCents === 0 ? "PAID" : "PENDING",
              amount: fromCentsString(totalCents === 0 ? 0 : payNowCents),
              currency: quote.currency,
              providerRef: totalCents === 0 ? `free_${booking.id.slice(0, 10)}` : null,
              paidAt: totalCents === 0 ? now : null,
              metadata: {
                simulated: isSimulation,
                policy: {
                  paymentMethod: input.paymentMethod,
                  depositPercent,
                  depositRequiredOnline,
                  payNowCents,
                  totalCents,
                },
                note: isSimulation
                  ? "Paiement simulé en développement — aucun argent réel n'a été débité."
                  : undefined,
              } satisfies Prisma.InputJsonObject,
            },
          });

          await tx.notification.create({
            data: {
              userId: actor.id,
              bookingId: booking.id,
              channel: "IN_APP",
              status: "SENT",
              title: confirmedImmediately ? "Réservation confirmée" : "Créneau réservé temporairement",
              body: confirmedImmediately
                ? `Votre réservation ${reference} au ${field.facility.name} est confirmée pour le ${formatInstant(new Date(quote.slot.startsAt), field.facility.timezone, "fr", "d MMMM yyyy")} à ${formatInstantTime(new Date(quote.slot.startsAt), field.facility.timezone)}.`
                : `Votre créneau ${reference} est bloqué pendant ${holdMinutes} minutes. Finalisez le paiement pour confirmer.`,
              sentAt: now,
            },
          });

          await writeAudit(tx, {
            actorId: actor.id,
            actorEmail: actor.email,
            action: "BOOKING_CREATED",
            entityType: "Booking",
            entityId: booking.id,
            metadata: {
              reference,
              fieldId: field.id,
              totalCents,
              payNowCents,
              coupon: quote.coupon?.code ?? null,
              paymentMethod: input.paymentMethod,
            },
          });

          return {
            bookingId: booking.id,
            reference,
            payNowCents,
            totalCents,
            currency: quote.currency,
            paymentId: payment.id,
            confirmedImmediately,
            simulated: isSimulation,
          };
        },
        { maxWait: 10_000, timeout: 25_000 },
      );
    } catch (error) {
      lastError = error;
      if (isOverlapError(error)) {
        throw new ConflictError("Ce créneau vient d'être réservé par un autre client.");
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        attempt < 2
      ) {
        continue; // Booking reference collision: generate a new one.
      }
      throw error;
    }
  }

  if (!txResult) throw (lastError ?? new ConflictError());

  // The provider call happens outside the database transaction. The hold
  // protects the slot while the payment is being created.
  if (txResult.confirmedImmediately) {
    void sendBookingEmail(txResult.bookingId, "confirmed");
    void notifyOwnerNewBooking(txResult.bookingId);
    return {
      bookingId: txResult.bookingId,
      reference: txResult.reference,
      status: "CONFIRMED",
      paymentId: txResult.paymentId,
      amountDueCents: txResult.totalCents,
      checkoutUrl: null,
      simulated: txResult.simulated,
    };
  }

  if (txResult.payNowCents > 0) {
    try {
      const adapter = getPaymentAdapter();
      const paymentResult = await adapter.createPayment({
        bookingId: txResult.bookingId,
        reference: txResult.reference,
        amountCents: txResult.payNowCents,
        currency: txResult.currency,
        method: "CARD",
        customerEmail: input.customerEmail,
        description: `Réservation ${txResult.reference} — PlayZone`,
        returnUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/booking/confirmation/${txResult.reference}`,
        idempotencyKey: `booking_${txResult.bookingId}`,
      });

      if (paymentResult.status === "PAID") {
        const confirmed = await markPaymentPaid({
          bookingId: txResult.bookingId,
          paymentId: txResult.paymentId,
          providerRef: paymentResult.providerRef,
          amountCents: txResult.payNowCents,
        });
        return {
          bookingId: txResult.bookingId,
          reference: txResult.reference,
          status: confirmed.booking.status,
          paymentId: txResult.paymentId,
          amountDueCents: Math.max(0, txResult.totalCents - txResult.payNowCents),
          checkoutUrl: null,
          simulated: paymentResult.simulated,
        };
      }

      await db.payment.update({
        where: { id: txResult.paymentId },
        data: {
          providerRef: paymentResult.providerRef,
          provider: adapter.id === "stripe" ? "STRIPE" : "SIMULATED",
        },
      });

      return {
        bookingId: txResult.bookingId,
        reference: txResult.reference,
        status: "PENDING",
        paymentId: txResult.paymentId,
        amountDueCents: Math.max(0, txResult.totalCents - txResult.payNowCents),
        checkoutUrl: paymentResult.checkoutUrl,
        simulated: paymentResult.simulated,
      };
    } catch (error) {
      await markPaymentFailed({
        bookingId: txResult.bookingId,
        paymentId: txResult.paymentId,
        reason: error instanceof Error ? error.message : "Erreur de paiement",
      });
      if (error instanceof PaymentError) throw error;
      throw new PaymentError("Le paiement n'a pas pu être initialisé. Aucune somme n'a été débitée.");
    }
  }

  return {
    bookingId: txResult.bookingId,
    reference: txResult.reference,
    status: "CONFIRMED",
    paymentId: txResult.paymentId,
    amountDueCents: txResult.totalCents,
    checkoutUrl: null,
    simulated: txResult.simulated,
  };
}

export async function cancelBooking(raw: unknown, actor: CurrentUser) {
  const input = parseOrThrow(cancelBookingSchema, raw);

  const booking = await db.booking.findUnique({
    where: { id: input.bookingId },
    include: {
      field: { include: { facility: true } },
      payments: true,
      customer: { select: { id: true, email: true, name: true } },
    },
  });

  if (!booking) throw new NotFoundError("Réservation introuvable.");

  const isCustomer = booking.customerId === actor.id;
  const isOwner = actor.ownerId === booking.field.facility.ownerId;
  const isAdmin = actor.role === "SUPER_ADMIN";
  if (!isCustomer && !isOwner && !isAdmin) {
    throw new ForbiddenError("Vous n'avez pas accès à cette réservation.");
  }

  if (booking.status !== "PENDING" && booking.status !== "CONFIRMED") {
    throw new ValidationError("Cette réservation ne peut plus être annulée.");
  }

  const now = new Date();
  const cutoff = new Date(
    booking.startsAt.getTime() - booking.field.facility.cancellationHours * 3_600_000,
  );

  if (isCustomer && !isOwner && !isAdmin && now > cutoff) {
    throw new ForbiddenError(
      `L'annulation en ligne n'est plus possible moins de ${booking.field.facility.cancellationHours} h avant le créneau. Contactez l'établissement.`,
    );
  }

  const refundable = booking.payments
    .filter((payment) => payment.status === "PAID" || payment.status === "PARTIALLY_REFUNDED")
    .map((payment) => ({
      paymentId: payment.id,
      amountCents: Math.max(0, toCents(payment.amount) - toCents(payment.amountRefunded)),
    }))
    .filter((row) => row.amountCents > 0);

  const result = await db.$transaction(async (tx) => {
    const updated = await tx.booking.updateMany({
      where: { id: booking.id, status: { in: ["PENDING", "CONFIRMED"] } },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancellationReason:
          input.reason?.trim() ||
          (isCustomer ? "Annulation demandée par le client" : "Annulation par l'établissement"),
        holdExpiresAt: null,
        amountDue: "0",
      },
    });

    if (updated.count === 0) {
      throw new ValidationError("Cette réservation vient d'être mise à jour.");
    }

    await tx.bookingHold.updateMany({
      where: { bookingId: booking.id, releasedAt: null },
      data: { releasedAt: now },
    });

    await applyCouponRelease(tx, booking.id);

    const refundIds: string[] = [];
    if (refundable.length > 0) {
      for (const row of refundable) {
        const refund = await tx.refund.create({
          data: {
            paymentId: row.paymentId,
            bookingId: booking.id,
            amount: fromCentsString(row.amountCents),
            currency: booking.currency,
            status: "REQUESTED",
            reason: "Annulation de réservation",
            requestedById: actor.id,
          },
        });
        refundIds.push(refund.id);
      }
    }

    await tx.commission.deleteMany({ where: { bookingId: booking.id } });

    await tx.notification.create({
      data: {
        userId: booking.customerId,
        bookingId: booking.id,
        channel: "IN_APP",
        status: "SENT",
        title: "Réservation annulée",
        body: `La réservation ${booking.reference} a été annulée.${refundable.length > 0 ? " Un remboursement a été initié." : ""}`,
        sentAt: now,
      },
    });

    await writeAudit(tx, {
      actorId: actor.id,
      actorEmail: actor.email,
      action: "BOOKING_CANCELLED",
      entityType: "Booking",
      entityId: booking.id,
      metadata: {
        reference: booking.reference,
        refunds: refundable.length,
        reason: input.reason ?? null,
      },
    });

    return { refundIds };
  });

  for (const refundId of result.refundIds) {
    await finalizeRefund(refundId, { id: actor.id, email: actor.email });
  }

  void sendBookingEmail(booking.id, "cancelled");

  return { bookingId: booking.id, refunds: result.refundIds.length };
}

/** Cron entry point: releases expired online holds. */
export async function expireHolds(limit = 100): Promise<number> {
  const now = new Date();
  const stale = await db.booking.findMany({
    where: { status: "PENDING", holdExpiresAt: { lt: now } },
    select: { id: true, reference: true },
    take: limit,
    orderBy: { holdExpiresAt: "asc" },
  });

  let expired = 0;

  for (const row of stale) {
    const changed = await db.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({
        where: { id: row.id, status: "PENDING" },
        data: { status: "EXPIRED", holdExpiresAt: null },
      });
      if (updated.count === 0) return false;

      await tx.bookingHold.updateMany({
        where: { bookingId: row.id, releasedAt: null },
        data: { releasedAt: now },
      });
      await tx.payment.updateMany({
        where: { bookingId: row.id, status: "PENDING" },
        data: { status: "FAILED", failureReason: "Délai de paiement dépassé" },
      });
      await applyCouponRelease(tx, row.id);

      const booking = await tx.booking.findUnique({
        where: { id: row.id },
        select: { customerId: true },
      });

      if (booking) {
        await tx.notification.create({
          data: {
            userId: booking.customerId,
            bookingId: row.id,
            channel: "IN_APP",
            status: "SENT",
            title: "Réservation expirée",
            body: `Le délai de paiement pour la réservation ${row.reference} est dépassé. Le créneau a été libéré.`,
            sentAt: now,
          },
        });
      }

      await writeAudit(tx, {
        action: "BOOKING_HOLD_EXPIRED",
        entityType: "Booking",
        entityId: row.id,
        metadata: { reference: row.reference },
      });

      return true;
    });

    if (changed) {
      expired += 1;
      void sendBookingEmail(row.id, "expired");
    }
  }

  return expired;
}

export async function completePastBookings(): Promise<number> {
  const result = await db.booking.updateMany({
    where: { status: "CONFIRMED", endsAt: { lt: new Date() } },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
  return result.count;
}

/**
 * Owner-side manual booking. Same conflict protections as an online booking,
 * but lead-time checks are relaxed and payment can be recorded immediately.
 */
export async function createManualBooking(raw: unknown, actor: CurrentUser) {
  const input = parseOrThrow(manualBookingSchema, raw);

  if (actor.role !== "OWNER" && actor.role !== "STAFF" && actor.role !== "SUPER_ADMIN") {
    throw new ForbiddenError("Accès réservé aux gérants.");
  }

  const field = await db.field.findUnique({
    where: { id: input.fieldId },
    include: { facility: { select: { ownerId: true, timezone: true, currency: true } } },
  });
  if (!field) throw new NotFoundError("Terrain introuvable.");
  if (actor.role !== "SUPER_ADMIN" && field.facility.ownerId !== actor.ownerId) {
    throw new ForbiddenError("Ce terrain appartient à un autre établissement.");
  }

  const startMinute = timeToMinutes(input.startTime);
  const dayStart = zonedMinutesToUtc(input.date, 0, field.facility.timezone);
  // Manual entries may backfill the current day, so ignore the online lead time.
  const nowForAvailability = new Date(dayStart.getTime() - 60_000);

  const tempPasswordHash = await hashPassword(`${randomUUID()}-Aa1`);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const result = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${input.fieldId}))::text AS lock`;
        await expireHoldsForField(tx, input.fieldId, new Date());

        const quote = await quoteBooking({
          fieldId: input.fieldId,
          dateKey: input.date,
          startMinute,
          durationMinutes: input.durationMinutes,
          client: tx,
          now: nowForAvailability,
        });

        let customer = await tx.user.findUnique({ where: { email: input.customerEmail } });
        if (!customer) {
          customer = await tx.user.create({
            data: {
              email: input.customerEmail,
              name: input.customerName,
              phone: input.customerPhone,
              passwordHash: tempPasswordHash,
              role: "CUSTOMER",
              locale: "fr",
              currency: quote.currency,
            },
          });
        }

        const now = new Date();
        const reference = generateBookingReference();
        const totalCents = quote.totalCents;
        const markPaid = input.markPaid && totalCents > 0;

        const booking = await tx.booking.create({
          data: {
            reference,
            fieldId: quote.field.id,
            customerId: customer.id,
            createdById: actor.id,
            status: "CONFIRMED",
            source: "MANUAL",
            startsAt: quote.slot.startsAt,
            endsAt: quote.slot.endsAt,
            durationMinutes: quote.slot.endMinute - quote.slot.startMinute,
            slotMinutes: quote.field.slotMinutes,
            currency: quote.currency,
            subtotal: fromCentsString(quote.subtotalCents),
            discount: "0",
            total: fromCentsString(totalCents),
            amountPaid: fromCentsString(markPaid ? totalCents : 0),
            amountDue: fromCentsString(markPaid ? 0 : totalCents),
            customerName: input.customerName,
            customerEmail: input.customerEmail,
            customerPhone: input.customerPhone,
            notes: input.notes ?? null,
            confirmedAt: now,
            priceBreakdown: priceBreakdownJson(quote),
          },
        });

        const payment = await tx.payment.create({
          data: {
            bookingId: booking.id,
            provider: "SIMULATED",
            method: input.paymentMethod,
            status: markPaid ? "PAID" : "PENDING",
            amount: fromCentsString(totalCents),
            currency: quote.currency,
            providerRef: markPaid ? `manual_${booking.id.slice(0, 12)}` : null,
            paidAt: markPaid ? now : null,
            metadata: {
              manual: true,
              recordedBy: actor.email,
              simulated: true,
              note: "Réservation créée manuellement par l'établissement.",
            } satisfies Prisma.InputJsonObject,
          },
        });

        if (markPaid && totalCents > 0) {
          const rate = Number(
            (
              await tx.ownerProfile.findUnique({
                where: { id: quote.field.facility.ownerId },
                select: { commissionRate: true },
              })
            )?.commissionRate ?? 5,
          );
          await tx.commission.create({
            data: {
              bookingId: booking.id,
              ownerId: quote.field.facility.ownerId,
              amount: fromCentsString(percentOf(totalCents, rate)),
              currency: quote.currency,
              rate: new Prisma.Decimal(rate),
              status: "PENDING",
            },
          });
        }

        await tx.notification.create({
          data: {
            userId: customer.id,
            bookingId: booking.id,
            channel: "IN_APP",
            status: "SENT",
            title: "Réservation enregistrée",
            body: `${quote.field.facility.name} a enregistré votre réservation ${reference}.`,
            sentAt: now,
          },
        });

        await writeAudit(tx, {
          actorId: actor.id,
          actorEmail: actor.email,
          action: "MANUAL_BOOKING_CREATED",
          entityType: "Booking",
          entityId: booking.id,
          metadata: { reference, fieldId: input.fieldId, totalCents, markPaid },
        });

        return {
          bookingId: booking.id,
          reference,
          paymentId: payment.id,
          totalCents,
          markPaid,
        };
      });

      void sendBookingEmail(result.bookingId, "confirmed");
      return result;
    } catch (error) {
      if (isOverlapError(error)) {
        throw new ConflictError("Ce créneau chevauche une réservation existante.");
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        attempt < 2
      ) {
        continue;
      }
      throw error;
    }
  }

  throw new ConflictError("Impossible de créer la réservation. Réessayez.");
}

/** Availability helper used by the customer API and field page. */
export async function getFieldAvailability(params: {
  fieldId: string;
  dateKey: string;
  durationMinutes?: number;
  now?: Date;
}) {
  const field = await loadBookableField(db, params.fieldId);
  if (!field) throw new NotFoundError("Terrain introuvable.");
  if (field.status !== "PUBLISHED" || field.facility.status !== "PUBLISHED") {
    throw new NotFoundError("Ce terrain n'est pas disponible.");
  }

  const duration = params.durationMinutes ?? field.slotMinutes;
  const clamped = Math.min(Math.max(duration, field.slotMinutes), field.maxDurationMinutes);

  const { day } = await computeDayAvailability(db, field, params.dateKey, clamped, {
    now: params.now,
  });

  return { field, day, durationMinutes: clamped };
}

/** Used by the owner calendar to render a date range. */
export async function getOwnerBookingsInRange(params: {
  ownerId: string;
  startsAt: Date;
  endsAt: Date;
  fieldId?: string;
}) {
  return db.booking.findMany({
    where: {
      field: { facility: { ownerId: params.ownerId } },
      ...(params.fieldId ? { fieldId: params.fieldId } : {}),
      startsAt: { lt: params.endsAt },
      endsAt: { gt: params.startsAt },
      status: { in: ["PENDING", "CONFIRMED", "COMPLETED", "NO_SHOW"] },
    },
    include: {
      field: { include: { sport: true, facility: { select: { name: true, timezone: true } } } },
      customer: { select: { name: true, email: true, phone: true } },
    },
    orderBy: { startsAt: "asc" },
  });
}

export { shiftDateKey, formatInstant };
