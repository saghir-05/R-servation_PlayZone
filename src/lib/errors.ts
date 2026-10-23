export class AppError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, options?: { code?: string; status?: number }) {
    super(message);
    this.name = "AppError";
    this.code = options?.code ?? "APP_ERROR";
    this.status = options?.status ?? 400;
  }
}

export class ValidationError extends AppError {
  readonly fieldErrors?: Record<string, string[]>;

  constructor(message = "Données invalides.", fieldErrors?: Record<string, string[]>) {
    super(message, { code: "VALIDATION_ERROR", status: 422 });
    this.name = "ValidationError";
    this.fieldErrors = fieldErrors;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Vous devez être connecté.") {
    super(message, { code: "UNAUTHORIZED", status: 401 });
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Accès refusé.") {
    super(message, { code: "FORBIDDEN", status: 403 });
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Ressource introuvable.") {
    super(message, { code: "NOT_FOUND", status: 404 });
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AppError {
  constructor(message = "Ce créneau vient d'être réservé.") {
    super(message, { code: "CONFLICT", status: 409 });
    this.name = "ConflictError";
  }
}

export class PaymentError extends AppError {
  constructor(message = "Le paiement n'a pas pu être initié.") {
    super(message, { code: "PAYMENT_ERROR", status: 402 });
    this.name = "PaymentError";
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/** Safe, user-facing message. Never leaks stack traces or SQL. */
export function toUserMessage(error: unknown, fallback = "Une erreur est survenue."): string {
  if (isAppError(error)) return error.message;
  if (error instanceof Error && process.env.NODE_ENV !== "production") {
    return fallback;
  }
  return fallback;
}

/** Detects the PostgreSQL overlap guard (trigger raises SQLSTATE 23P01). */
export function isOverlapError(error: unknown): boolean {
  if (!error) return false;
  const text = error instanceof Error ? `${error.message} ${String((error as { code?: string }).code ?? "")}` : String(error);
  return (
    text.includes("BOOKING_OVERLAP") ||
    text.includes("23P01") ||
    text.toLowerCase().includes("exclusion constraint") ||
    text.toLowerCase().includes("could not serialize")
  );
}
