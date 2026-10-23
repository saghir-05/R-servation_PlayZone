import { NextResponse } from "next/server";
import { createBooking } from "@/lib/booking/service";
import { getCurrentUser } from "@/lib/guards";
import { isAppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vous devez être connecté pour réserver." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  try {
    const result = await createBooking(payload, user);
    return NextResponse.json(
      {
        bookingId: result.bookingId,
        reference: result.reference,
        status: result.status,
        amountDueCents: result.amountDueCents,
        simulated: result.simulated,
        checkoutUrl: result.checkoutUrl,
      },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: isAppError(error) ? error.message : "La réservation n'a pas pu être créée.",
        fieldErrors: isAppError(error) && "fieldErrors" in error ? error.fieldErrors : undefined,
      },
      { status: isAppError(error) ? error.status : 500 },
    );
  }
}
