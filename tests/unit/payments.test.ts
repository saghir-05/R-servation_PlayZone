import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { SimulatedPaymentAdapter, StripePaymentAdapter, getPaymentAdapter, isSimulatedPayments } from "@/lib/payments/provider";

const adapter = new SimulatedPaymentAdapter();

afterEach(() => {
  delete process.env.PAYMENT_WEBHOOK_SECRET;
});

describe("SimulatedPaymentAdapter", () => {
  it("creates an instantly paid, clearly simulated payment", async () => {
    const result = await adapter.createPayment({
      bookingId: "booking-1",
      reference: "PZ-TEST-1",
      amountCents: 20_000,
      currency: "MAD",
      method: "CARD",
      customerEmail: "client@example.com",
      description: "Terrain",
      returnUrl: "http://localhost:3000/confirmation",
      idempotencyKey: "idem-key-123",
    });

    expect(result.simulated).toBe(true);
    expect(result.status).toBe("PAID");
    expect(result.checkoutUrl).toBeNull();
    expect(result.providerRef).toContain("sim_");
  });

  it("parses an unsigned webhook in development", async () => {
    const event = await adapter.verifyWebhook(
      JSON.stringify({
        id: "evt_1",
        type: "payment.paid",
        data: { bookingId: "booking-1", providerRef: "sim_1", amount: 20_000, currency: "MAD" },
      }),
      new Headers(),
    );

    expect(event).toMatchObject({
      eventId: "evt_1",
      type: "payment.paid",
      bookingId: "booking-1",
      amountCents: 20_000,
      currency: "MAD",
    });
  });

  it("rejects a bad signature when a secret is configured", async () => {
    process.env.PAYMENT_WEBHOOK_SECRET = "super-secret";
    const body = JSON.stringify({ id: "evt_2", type: "payment.paid", data: {} });

    await expect(adapter.verifyWebhook(body, new Headers({ "x-playzone-signature": "sha256=bad" }))).rejects.toThrow();

    const signature = `sha256=${createHmac("sha256", "super-secret").update(body).digest("hex")}`;
    const event = await adapter.verifyWebhook(body, new Headers({ "x-playzone-signature": signature }));
    expect(event.eventId).toBe("evt_2");
  });

  it("rejects malformed payloads", async () => {
    await expect(adapter.verifyWebhook(JSON.stringify({ id: "evt" }), new Headers())).rejects.toThrow();
  });

  it("returns a simulated refund", async () => {
    const refund = await adapter.refund({
      providerRef: "sim_1",
      amountCents: 10_000,
      currency: "MAD",
      idempotencyKey: "refund-key",
    });
    expect(refund).toMatchObject({ status: "PROCESSED", simulated: true });
  });
});

describe("provider selection", () => {
  it("selects the simulated adapter by default", () => {
    expect(getPaymentAdapter("simulated").id).toBe("simulated");
    expect(isSimulatedPayments("simulated")).toBe(true);
    expect(isSimulatedPayments("stripe")).toBe(false);
  });

  it("does not report Stripe as configured without credentials", () => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    expect(new StripePaymentAdapter().isConfigured()).toBe(false);
  });
});
