import { randomInt } from "node:crypto";

/**
 * Human-readable booking reference, e.g. PZ-7K2M9Q4X.
 * Ambiguous characters (0/O, 1/I) are excluded.
 */
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateBookingReference(): string {
  let body = "";
  for (let i = 0; i < 8; i += 1) {
    body += ALPHABET[randomInt(0, ALPHABET.length)];
  }
  return `PZ-${body}`;
}

export function isValidBookingReference(value: string): boolean {
  return /^PZ-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/.test(value);
}

/** URL-safe identifier for owner-created idempotency keys. */
export function generateIdempotencyKey(prefix = "pay"): string {
  const bytes = new Uint8Array(16);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = randomInt(0, 256);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
