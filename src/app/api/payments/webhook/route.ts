import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { processPaymentWebhook } from "@/lib/payments/service";
import { isAppError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Provider webhook endpoint. The provider is selected exclusively through the
 * server-side PAYMENT_PROVIDER variable: a client must never be able to pick a
 * more permissive adapter.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();

  try {
    const result = await processPaymentWebhook(env.paymentProvider, rawBody, request.headers);
    return NextResponse.json({ received: true, duplicate: result.duplicate });
  } catch (error) {
    console.error("[payments] webhook rejected", error);
    return NextResponse.json(
      { received: false, error: isAppError(error) ? error.message : "Webhook invalide." },
      { status: isAppError(error) ? error.status : 400 },
    );
  }
}
