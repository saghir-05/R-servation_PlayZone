/**
 * Server-side environment access. Values are read lazily so that importing
 * this module never throws during `next build` when an optional integration is
 * not configured.
 */

function read(name: string, fallback = ""): string {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
}

export const env = {
  get databaseUrl() {
    return read("DATABASE_URL", "postgresql://localhost:5432/playzone");
  },
  get pgliteDataDir() {
    return process.env.PGLITE_DATA_DIR?.trim() || null;
  },
  get authSecret() {
    return read("AUTH_SECRET", "playzone-development-only-secret-change-me");
  },
  get appUrl() {
    return read("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
  },
  get defaultCurrency() {
    return read("DEFAULT_CURRENCY", "MAD");
  },
  get defaultTimezone() {
    return read("DEFAULT_TIMEZONE", "Africa/Casablanca");
  },
  get paymentProvider() {
    return read("PAYMENT_PROVIDER", "simulated").toLowerCase();
  },
  get paymentWebhookSecret() {
    return read("PAYMENT_WEBHOOK_SECRET", "");
  },
  get stripeSecretKey() {
    return read("STRIPE_SECRET_KEY", "");
  },
  get stripeWebhookSecret() {
    return read("STRIPE_WEBHOOK_SECRET", "");
  },
  get smtpHost() {
    return read("SMTP_HOST", "");
  },
  get smtpPort() {
    return Number(read("SMTP_PORT", "587"));
  },
  get smtpUser() {
    return read("SMTP_USER", "");
  },
  get smtpPassword() {
    return read("SMTP_PASSWORD", "");
  },
  get smtpFrom() {
    return read("SMTP_FROM", "PlayZone <no-reply@playzone.local>");
  },
  get cronSecret() {
    return read("CRON_SECRET", "");
  },
  get uploadDir() {
    return read("UPLOAD_DIR", "public/uploads");
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
};

export function isEmailConfigured(): boolean {
  return env.smtpHost.length > 0;
}

export function isStripeConfigured(): boolean {
  return env.stripeSecretKey.startsWith("sk_") && env.stripeWebhookSecret.length > 0;
}
