import { NextResponse } from "next/server";
import { getFieldAvailability } from "@/lib/booking/service";
import { isDateKey } from "@/lib/dates";
import { isAppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const fieldId = url.searchParams.get("fieldId") ?? "";
  const date = url.searchParams.get("date") ?? "";
  const duration = Number(url.searchParams.get("duration")) || undefined;

  if (!fieldId || !isDateKey(date)) {
    return NextResponse.json({ error: "Paramètres invalides." }, { status: 400 });
  }

  try {
    const result = await getFieldAvailability({ fieldId, dateKey: date, durationMinutes: duration });
    return NextResponse.json({
      fieldId,
      date,
      durationMinutes: result.durationMinutes,
      slotMinutes: result.field.slotMinutes,
      timezone: result.field.facility.timezone,
      currency: result.field.facility.currency,
      opening: result.day.opening
        ? {
            opensMinute: result.day.opening.opensMinute,
            closesMinute: result.day.opening.closesMinute,
            isClosed: result.day.isClosed,
            reason: result.day.message ?? null,
          }
        : {
            opensMinute: null,
            closesMinute: null,
            isClosed: result.day.isClosed,
            reason: result.day.message ?? null,
          },
      slots: result.day.slots.map((slot) => ({
        startMinute: slot.startMinute,
        endMinute: slot.endMinute,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        available: slot.available,
        priceCents: slot.priceCents,
        isPeak: slot.isPeak,
        reason: slot.reason ?? null,
      })),
    });
  } catch (error) {
    return NextResponse.json(
      { error: isAppError(error) ? error.message : "Impossible de charger les disponibilités." },
      { status: isAppError(error) ? error.status : 500 },
    );
  }
}
