import { NextResponse } from "next/server";
import { quoteBooking } from "@/lib/booking/context";
import { getCurrentUser } from "@/lib/guards";
import { isDateKey, timeToMinutes } from "@/lib/dates";
import { isAppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const fieldId = url.searchParams.get("fieldId") ?? "";
  const date = url.searchParams.get("date") ?? "";
  const start = url.searchParams.get("start") ?? "";
  const duration = Number(url.searchParams.get("duration")) || 60;
  const couponCode = url.searchParams.get("coupon")?.trim() || null;

  if (!fieldId || !isDateKey(date) || !start) {
    return NextResponse.json({ error: "Paramètres invalides." }, { status: 400 });
  }

  try {
    const user = await getCurrentUser();
    const quote = await quoteBooking({
      fieldId,
      dateKey: date,
      startMinute: timeToMinutes(start),
      durationMinutes: duration,
      couponCode,
      userId: user?.id ?? null,
    });

    return NextResponse.json({
      subtotalCents: quote.subtotalCents,
      discountCents: quote.discountCents,
      totalCents: quote.totalCents,
      currency: quote.currency,
      coupon: quote.coupon
        ? { code: quote.coupon.code, type: quote.coupon.type }
        : null,
      couponMessage:
        quote.couponEvaluation && !quote.couponEvaluation.ok ? quote.couponEvaluation.message : null,
      startsAt: quote.slot.startsAt,
      endsAt: quote.slot.endsAt,
      isPeak: quote.slot.isPeak,
      depositPercent: quote.field.facility.depositPercent,
      requireDepositOnline: quote.field.facility.requireDepositOnline,
      allowPayAtVenue: quote.field.facility.allowPayAtVenue,
    });
  } catch (error) {
    return NextResponse.json(
      { error: isAppError(error) ? error.message : "Impossible de calculer le prix." },
      { status: isAppError(error) ? error.status : 500 },
    );
  }
}
