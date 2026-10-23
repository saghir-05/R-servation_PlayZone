import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env, isStripeConfigured } from "@/lib/env";
import { PaymentError } from "@/lib/errors";

export type PaymentMethodLike = "CARD" | "CASH" | "BANK_TRANSFER" | "WALLET";

export type CreatePaymentInput = {
  bookingId: string;
  reference: string;
  amountCents: number;
  currency: string;
  method: PaymentMethodLike;
  customerEmail: string;
  description: string;
  returnUrl: string;
  idempotencyKey: string;
};

export type CreatePaymentResult = {
  providerRef: string;
  status: "PENDING" | "PAID";
  checkoutUrl: string | null;
  /** True when no real money moved (development simulation). */
  simulated: boolean;
};

export type PaymentWebhookEvent = {
  eventId: string;
  type: "payment.paid" | "payment.failed" | "refund.processed" | "ignored";
  bookingId: string | null;
  providerRef: string | null;
  amountCents: number | null;
  currency: string | null;
};

export type RefundResult = {
  providerRef: string;
  status: "PROCESSED" | "REQUESTED" | "FAILED";
  simulated: boolean;
};

export interface PaymentAdapter {
  readonly id: "simulated" | "stripe";
  isConfigured(): boolean;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  verifyWebhook(rawBody: string, headers: Headers): Promise<PaymentWebhookEvent>;
  refund(input: {
    providerRef: string;
    amountCents: number;
    currency: string;
    reason?: string;
    idempotencyKey: string;
  }): Promise<RefundResult>;
}

function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

// ---------------------------------------------------------------------------
// Simulated provider — no real transaction is ever created.
// ---------------------------------------------------------------------------

export class SimulatedPaymentAdapter implements PaymentAdapter {
  readonly id = "simulated" as const;

  isConfigured() {
    return true;
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    return {
      providerRef: `sim_${input.idempotencyKey.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 40)}`,
      status: "PAID",
      checkoutUrl: null,
      simulated: true,
    };
  }

  async verifyWebhook(rawBody: string, headers: Headers): Promise<PaymentWebhookEvent> {
    const secret = env.paymentWebhookSecret;
    const signature = headers.get("x-playzone-signature") ?? "";

    if (secret) {
      const expected = `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
      if (!safeEqual(expected, signature)) {
        throw new PaymentError("Signature de webhook invalide.");
      }
    } else if (!env.isProduction) {
      // Local development without a configured secret: reject unsigned
      // webhooks in production, accept them in dev with a clear log.
      console.warn("[payments] Webhook accepted without signature: PAYMENT_WEBHOOK_SECRET is empty (development only).");
    } else {
      throw new PaymentError("PAYMENT_WEBHOOK_SECRET manquant.");
    }

    const payload = z
      .object({
        id: z.string().min(1),
        type: z.enum(["payment.paid", "payment.failed", "refund.processed"]),
        data: z.object({
          bookingId: z.string().optional(),
          providerRef: z.string().optional(),
          amount: z.number().int().nonnegative().optional(),
          currency: z.string().optional(),
        }),
      })
      .safeParse(JSON.parse(rawBody));

    if (!payload.success) throw new PaymentError("Payload de webhook invalide.");

    return {
      eventId: payload.data.id,
      type: payload.data.type,
      bookingId: payload.data.data.bookingId ?? null,
      providerRef: payload.data.data.providerRef ?? null,
      amountCents: payload.data.data.amount ?? null,
      currency: payload.data.data.currency ?? null,
    };
  }

  async refund(input: {
    providerRef: string;
    amountCents: number;
    currency: string;
    reason?: string;
    idempotencyKey: string;
  }): Promise<RefundResult> {
    return {
      providerRef: `simrefund_${input.idempotencyKey.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 36)}`,
      status: "PROCESSED",
      simulated: true,
    };
  }
}

// ---------------------------------------------------------------------------
// Stripe provider — real integration, requires credentials.
// ---------------------------------------------------------------------------

const stripeWebhookSchema = z.object({
  id: z.string(),
  type: z.string(),
  data: z.object({ object: z.record(z.string(), z.unknown()) }),
});

export class StripePaymentAdapter implements PaymentAdapter {
  readonly id = "stripe" as const;

  isConfigured() {
    return isStripeConfigured();
  }

  private assertConfigured() {
    if (!this.isConfigured()) {
      throw new PaymentError(
        "Stripe n'est pas configuré. Renseignez STRIPE_SECRET_KEY et STRIPE_WEBHOOK_SECRET, ou utilisez PAYMENT_PROVIDER=simulated.",
      );
    }
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    this.assertConfigured();

    const body = new URLSearchParams();
    body.set("mode", "payment");
    body.set("success_url", `${input.returnUrl}?payment=success`);
    body.set("cancel_url", `${input.returnUrl}?payment=cancelled`);
    body.set("client_reference_id", input.bookingId);
    body.set("customer_email", input.customerEmail);
    body.set("line_items[0][quantity]", "1");
    body.set("line_items[0][price_data][currency]", input.currency.toLowerCase());
    body.set("line_items[0][price_data][unit_amount]", String(input.amountCents));
    body.set("line_items[0][price_data][product_data][name]", input.description);
    body.set("metadata[bookingId]", input.bookingId);
    body.set("metadata[reference]", input.reference);
    body.set("payment_intent_data[metadata][bookingId]", input.bookingId);
    body.set("payment_intent_data[metadata][reference]", input.reference);

    const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": input.idempotencyKey,
      },
      body,
    });

    const json = (await response.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!response.ok || !json.id || !json.url) {
      throw new PaymentError(json.error?.message || "Stripe a refusé de créer la session.");
    }

    return {
      providerRef: json.id,
      status: "PENDING",
      checkoutUrl: json.url,
      simulated: false,
    };
  }

  async verifyWebhook(rawBody: string, headers: Headers): Promise<PaymentWebhookEvent> {
    this.assertConfigured();
    const header = headers.get("stripe-signature");
    if (!header) throw new PaymentError("En-tête Stripe-Signature manquant.");

    const parts = Object.fromEntries(
      header.split(",").map((part) => {
        const [key, value] = part.split("=");
        return [key?.trim(), value?.trim()];
      }),
    ) as { t?: string; v1?: string };

    if (!parts.t || !parts.v1) throw new PaymentError("Signature Stripe invalide.");
    if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) {
      throw new PaymentError("Webhook Stripe expiré.");
    }

    const expected = createHmac("sha256", env.stripeWebhookSecret)
      .update(`${parts.t}.${rawBody}`)
      .digest("hex");

    if (!safeEqual(expected, parts.v1)) {
      throw new PaymentError("Signature Stripe invalide.");
    }

    const parsed = stripeWebhookSchema.safeParse(JSON.parse(rawBody));
    if (!parsed.success) throw new PaymentError("Payload Stripe invalide.");

    const object = parsed.data.data.object;
    const metadata = (object.metadata as Record<string, string> | undefined) ?? {};
    const bookingId = metadata.bookingId ?? (object.client_reference_id as string | undefined) ?? null;
    const providerRef =
      (object.payment_intent as string | undefined) ??
      (object.id as string | undefined) ??
      null;

    let type: PaymentWebhookEvent["type"] = "ignored";
    if (parsed.data.type === "checkout.session.completed" || parsed.data.type === "payment_intent.succeeded") {
      type = "payment.paid";
    } else if (
      parsed.data.type === "payment_intent.payment_failed" ||
      parsed.data.type === "checkout.session.expired"
    ) {
      type = "payment.failed";
    } else if (parsed.data.type === "charge.refunded") {
      type = "refund.processed";
    }

    const amount =
      typeof object.amount_total === "number"
        ? object.amount_total
        : typeof object.amount_received === "number"
          ? object.amount_received
          : typeof object.amount === "number"
            ? object.amount
            : null;

    return {
      eventId: parsed.data.id,
      type,
      bookingId,
      providerRef,
      amountCents: amount,
      currency: typeof object.currency === "string" ? object.currency.toUpperCase() : null,
    };
  }

  async refund(input: {
    providerRef: string;
    amountCents: number;
    currency: string;
    reason?: string;
    idempotencyKey: string;
  }): Promise<RefundResult> {
    this.assertConfigured();

    // providerRef may be a Checkout Session id; Stripe refunds need the
    // underlying PaymentIntent.
    let paymentIntent = input.providerRef;
    if (paymentIntent.startsWith("cs_")) {
      const sessionResponse = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(paymentIntent)}`,
        { headers: { Authorization: `Bearer ${env.stripeSecretKey}` } },
      );
      const session = (await sessionResponse.json()) as { payment_intent?: string; error?: { message?: string } };
      if (!sessionResponse.ok || !session.payment_intent) {
        throw new PaymentError(session.error?.message || "Paiement Stripe introuvable.");
      }
      paymentIntent = session.payment_intent;
    }

    const body = new URLSearchParams();
    body.set("payment_intent", paymentIntent);
    body.set("amount", String(input.amountCents));
    if (input.reason) body.set("metadata[reason]", input.reason.slice(0, 200));

    const response = await fetch("https://api.stripe.com/v1/refunds", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": input.idempotencyKey,
      },
      body,
    });

    const json = (await response.json()) as { id?: string; status?: string; error?: { message?: string } };
    if (!response.ok || !json.id) {
      throw new PaymentError(json.error?.message || "Stripe a refusé le remboursement.");
    }

    return {
      providerRef: json.id,
      status: json.status === "failed" ? "FAILED" : "PROCESSED",
      simulated: false,
    };
  }
}

let simulatedAdapter: SimulatedPaymentAdapter | null = null;
let stripeAdapter: StripePaymentAdapter | null = null;

export function getPaymentAdapter(provider = env.paymentProvider): PaymentAdapter {
  if (provider === "stripe") {
    stripeAdapter ??= new StripePaymentAdapter();
    return stripeAdapter;
  }
  simulatedAdapter ??= new SimulatedPaymentAdapter();
  return simulatedAdapter;
}

export function isSimulatedPayments(provider = env.paymentProvider): boolean {
  return provider !== "stripe";
}
