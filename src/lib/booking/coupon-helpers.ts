import type { Prisma } from "@prisma/client";

/** Records a coupon redemption and increments the usage counter atomically. */
export async function applyCouponUsage(
  tx: Prisma.TransactionClient,
  input: { couponId: string; userId: string; bookingId: string },
) {
  await tx.couponRedemption.create({
    data: {
      couponId: input.couponId,
      userId: input.userId,
      bookingId: input.bookingId,
    },
  });

  await tx.coupon.update({
    where: { id: input.couponId },
    data: { redemptionCount: { increment: 1 } },
  });
}

/**
 * Releases a coupon when a booking is cancelled/expired. The counter can never
 * go below zero even if a double-release is triggered.
 */
export async function applyCouponRelease(
  tx: Prisma.TransactionClient,
  bookingId: string,
) {
  const redemption = await tx.couponRedemption.findUnique({ where: { bookingId } });
  if (!redemption) return;

  await tx.coupon.updateMany({
    where: { id: redemption.couponId, redemptionCount: { gt: 0 } },
    data: { redemptionCount: { decrement: 1 } },
  });

  await tx.couponRedemption.delete({ where: { bookingId } }).catch(() => undefined);
}
