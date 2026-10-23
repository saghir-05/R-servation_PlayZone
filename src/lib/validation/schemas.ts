import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Adresse e-mail invalide.")
  .max(255)
  .email("Adresse e-mail invalide.");

export const passwordSchema = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
  .max(72, "Le mot de passe est trop long.")
  .regex(/[A-Za-z]/, "Le mot de passe doit contenir une lettre.")
  .regex(/[0-9]/, "Le mot de passe doit contenir un chiffre.");

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s().-]{5,19}$/, "Numéro de téléphone invalide.");

export const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .or(z.literal(""))
    .transform((value) => (value ? value : undefined));

export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.")
  .refine((value) => !Number.isNaN(new Date(`${value}T12:00:00Z`).getTime()), "Date invalide.");

export const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure invalide (format HH:mm).");

export const idSchema = z.string().trim().min(1).max(64);

export const localeSchema = z.enum(["fr", "en", "ar"]);
export const currencySchema = z.enum(["MAD", "EUR", "USD"]);

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Votre nom est requis.").max(80),
    email: emailSchema,
    phone: phoneSchema.optional().or(z.literal("")),
    password: passwordSchema,
    confirmPassword: z.string(),
    accountType: z.enum(["customer", "owner"]).default("customer"),
    businessName: z.string().trim().max(120).optional().or(z.literal("")),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: "Vous devez accepter les conditions d'utilisation." }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas.",
    path: ["confirmPassword"],
  })
  .refine(
    (data) => data.accountType !== "owner" || (data.businessName && data.businessName.length >= 2),
    { message: "Le nom de votre établissement est requis.", path: ["businessName"] },
  );

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Mot de passe requis.").max(200),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Votre nom est requis.").max(80),
  phone: phoneSchema.optional().or(z.literal("")),
  locale: localeSchema,
  currency: currencySchema,
  image: z.string().trim().url("URL invalide.").max(500).optional().or(z.literal("")),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Mot de passe actuel requis."),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas.",
    path: ["confirmPassword"],
  });

// ---------------------------------------------------------------------------
// Booking
// ---------------------------------------------------------------------------

export const durationSchema = z.coerce
  .number()
  .int("Durée invalide.")
  .min(15, "Durée minimale : 15 minutes.")
  .max(480, "Durée maximale : 8 heures.");

export const bookingDraftSchema = z.object({
  fieldId: idSchema,
  date: dateKeySchema,
  startTime: timeSchema,
  durationMinutes: durationSchema,
});

export const createBookingSchema = bookingDraftSchema.extend({
  customerName: z.string().trim().min(2, "Votre nom est requis.").max(80),
  customerEmail: emailSchema,
  customerPhone: phoneSchema,
  notes: optionalText(500),
  couponCode: z
    .string()
    .trim()
    .max(40)
    .optional()
    .or(z.literal(""))
    .transform((value) => (value ? value.toUpperCase() : undefined)),
  paymentMethod: z.enum(["ONLINE", "VENUE"]),
  acceptRules: z.literal(true, {
    errorMap: () => ({ message: "Vous devez accepter les règles de l'établissement." }),
  }),
});

export const cancelBookingSchema = z.object({
  bookingId: idSchema,
  reason: z.string().trim().max(300).optional(),
});

export const reviewSchema = z.object({
  bookingId: idSchema,
  rating: z.coerce.number().int().min(1, "Note requise.").max(5),
  comment: optionalText(1000),
});

// ---------------------------------------------------------------------------
// Owner
// ---------------------------------------------------------------------------

export const surfaceSchema = z.enum([
  "NATURAL_GRASS",
  "ARTIFICIAL_GRASS",
  "FUTSAL_COURT",
  "PADEL_COURT",
  "HARD_COURT",
  "CLAY",
  "INDOOR",
]);

export const facilitySchema = z.object({
  name: z.string().trim().min(2, "Le nom est requis.").max(120),
  description: optionalText(3000),
  address: z.string().trim().min(5, "L'adresse est requise.").max(300),
  city: z.string().trim().min(2, "La ville est requise.").max(80),
  region: optionalText(80),
  postalCode: optionalText(20),
  phone: phoneSchema.optional().or(z.literal("")),
  email: z.string().trim().email("E-mail invalide.").optional().or(z.literal("")),
  website: z.string().trim().url("URL invalide.").optional().or(z.literal("")),
  coverImage: z.string().trim().max(1000).optional().or(z.literal("")),
  rules: optionalText(3000),
  timezone: z.string().trim().min(3).max(60).default("Africa/Casablanca"),
});

const facilityPolicySchema = z.object({
  cancellationHours: z.coerce.number().int().min(0).max(720).default(24),
  minAdvanceMinutes: z.coerce.number().int().min(0).max(10080).default(60),
  maxAdvanceDays: z.coerce.number().int().min(0).max(365).default(60),
  depositPercent: z.coerce.number().int().min(0).max(100).default(0),
  allowPayAtVenue: z.coerce.boolean().default(true),
  requireDepositOnline: z.coerce.boolean().default(false),
});

export const createFacilityFieldSchema = facilitySchema.merge(facilityPolicySchema).extend({
  fieldName: z.string().trim().min(2, "Le nom du terrain est requis.").max(120),
  sportId: idSchema,
  surface: surfaceSchema,
  capacity: z.coerce.number().int().min(2).max(60).default(10),
  indoor: z.coerce.boolean().default(false),
  slotMinutes: z.coerce.number().int().min(15).max(240).default(60),
  minDurationMinutes: z.coerce.number().int().min(15).max(480).default(60),
  maxDurationMinutes: z.coerce.number().int().min(15).max(480).default(180),
  basePrice: z.coerce.number().min(0, "Prix invalide.").max(100000),
  peakPrice: z.coerce.number().min(0).max(100000).optional(),
  weekendPrice: z.coerce.number().min(0).max(100000).optional(),
}).refine((data) => data.maxDurationMinutes >= data.minDurationMinutes, {
  message: "La durée maximale doit être supérieure à la durée minimale.",
  path: ["maxDurationMinutes"],
}).refine((data) => data.maxDurationMinutes % data.slotMinutes === 0, {
  message: "La durée maximale doit être un multiple du créneau.",
  path: ["maxDurationMinutes"],
});

export const updateFacilitySchema = facilitySchema.merge(facilityPolicySchema).extend({
  facilityId: idSchema,
});

export const createFieldSchema = z
  .object({
    facilityId: idSchema,
    fieldName: z.string().trim().min(2, "Le nom du terrain est requis.").max(120),
    sportId: idSchema,
    surface: surfaceSchema,
    capacity: z.coerce.number().int().min(2).max(60).default(10),
    indoor: z.coerce.boolean().default(false),
    slotMinutes: z.coerce.number().int().min(15).max(240).default(60),
    minDurationMinutes: z.coerce.number().int().min(15).max(480).default(60),
    maxDurationMinutes: z.coerce.number().int().min(15).max(480).default(180),
    basePrice: z.coerce.number().min(0, "Prix invalide.").max(100000),
    peakPrice: z.coerce.number().min(0).max(100000).optional(),
    weekendPrice: z.coerce.number().min(0).max(100000).optional(),
    status: z.enum(["DRAFT", "PUBLISHED", "PAUSED", "MAINTENANCE"]).default("DRAFT"),
  })
  .refine((data) => data.maxDurationMinutes >= data.minDurationMinutes, {
    message: "La durée maximale doit être supérieure à la durée minimale.",
    path: ["maxDurationMinutes"],
  })
  .refine((data) => data.maxDurationMinutes % data.slotMinutes === 0, {
    message: "La durée maximale doit être un multiple du créneau.",
    path: ["maxDurationMinutes"],
  });

export const updateFieldSchema = z.object({
  fieldId: idSchema,
  name: z.string().trim().min(2).max(120),
  description: optionalText(2000),
  sportId: idSchema,
  surface: surfaceSchema,
  capacity: z.coerce.number().int().min(2).max(60),
  indoor: z.coerce.boolean(),
  slotMinutes: z.coerce.number().int().min(15).max(240),
  minDurationMinutes: z.coerce.number().int().min(15).max(480),
  maxDurationMinutes: z.coerce.number().int().min(15).max(480),
  status: z.enum(["DRAFT", "PUBLISHED", "PAUSED", "MAINTENANCE"]),
});

export const pricingRuleSchema = z.object({
  fieldId: idSchema,
  ruleId: idSchema.optional().or(z.literal("")),
  label: z.string().trim().min(2, "Libellé requis.").max(80),
  dayOfWeek: z
    .string()
    .optional()
    .transform((value) => (value === undefined || value === "" || value === "all" ? null : Number(value)))
    .refine((value) => value === null || (Number.isInteger(value) && value >= 0 && value <= 6), {
      message: "Jour invalide.",
    }),
  startTime: timeSchema,
  endTime: timeSchema,
  pricePerHour: z.coerce.number().min(0, "Prix invalide.").max(100000),
  priority: z.coerce.number().int().min(0).max(100).default(0),
  isPeak: z.coerce.boolean().default(false),
  validFrom: z.string().optional().or(z.literal("")),
  validTo: z.string().optional().or(z.literal("")),
}).refine((data) => data.endTime > data.startTime, {
  message: "L'heure de fin doit être après l'heure de début.",
  path: ["endTime"],
});

export const openingHoursSchema = z.object({
  facilityId: idSchema,
  hours: z
    .array(
      z.object({
        dayOfWeek: z.coerce.number().int().min(0).max(6),
        isClosed: z.boolean(),
        opensMinute: z.coerce.number().int().min(0).max(1439),
        closesMinute: z.coerce.number().int().min(1).max(1440),
      }),
    )
    .length(7),
});

export const availabilityExceptionSchema = z.object({
  facilityId: idSchema,
  fieldId: z.string().optional().or(z.literal("")),
  type: z.enum(["CLOSURE", "MAINTENANCE", "BLOCKED_SLOT", "SPECIAL_HOURS"]),
  date: dateKeySchema,
  endDate: z.string().optional().or(z.literal("")),
  startTime: timeSchema.optional().or(z.literal("")),
  endTime: timeSchema.optional().or(z.literal("")),
  reason: optionalText(300),
});

export const manualBookingSchema = z.object({
  fieldId: idSchema,
  date: dateKeySchema,
  startTime: timeSchema,
  durationMinutes: durationSchema,
  customerName: z.string().trim().min(2).max(80),
  customerEmail: emailSchema,
  customerPhone: phoneSchema,
  notes: optionalText(500),
  markPaid: z.coerce.boolean().default(false),
  paymentMethod: z.enum(["CASH", "CARD", "BANK_TRANSFER"]).default("CASH"),
});

export const recordPaymentSchema = z.object({
  bookingId: idSchema,
  amount: z.coerce.number().min(0.01, "Montant invalide.").max(100000),
  method: z.enum(["CASH", "CARD", "BANK_TRANSFER"]).default("CASH"),
  reference: optionalText(120),
});

export const refundSchema = z.object({
  paymentId: idSchema,
  amount: z.coerce.number().min(0.01, "Montant invalide.").max(100000),
  reason: z.string().trim().min(3, "Motif requis.").max(300),
});

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export const couponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, "Code trop court.")
    .max(30)
    .regex(/^[A-Z0-9_-]+$/i, "Lettres, chiffres, tirets uniquement.")
    .transform((value) => value.toUpperCase()),
  type: z.enum(["PERCENT", "FIXED"]),
  value: z.coerce.number().min(0.01, "Valeur invalide.").max(100000),
  minAmount: z.coerce.number().min(0).max(100000).optional(),
  maxDiscount: z.coerce.number().min(0).max(100000).optional(),
  startsAt: z.string().optional().or(z.literal("")),
  endsAt: z.string().optional().or(z.literal("")),
  maxRedemptions: z.coerce.number().int().min(1).max(100000).optional(),
  perCustomerLimit: z.coerce.number().int().min(1).max(100).default(1),
  ownerId: z.string().optional().or(z.literal("")),
  fieldId: z.string().optional().or(z.literal("")),
  description: optionalText(200),
  isActive: z.coerce.boolean().default(true),
});

export const platformSettingsSchema = z.object({
  commissionRate: z.coerce.number().min(0).max(50),
  holdMinutes: z.coerce.number().int().min(5).max(120),
  maxAdvanceDays: z.coerce.number().int().min(1).max(365),
  currency: currencySchema,
  supportEmail: z.string().trim().email("E-mail invalide."),
});

export const userRoleSchema = z.object({
  userId: idSchema,
  role: z.enum(["CUSTOMER", "OWNER", "STAFF", "SUPER_ADMIN"]),
});

export const ownerVerificationSchema = z.object({
  ownerId: idSchema,
  decision: z.enum(["VERIFIED", "REJECTED", "SUSPENDED"]),
  note: optionalText(300),
});

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export const fieldSearchSchema = z.object({
  q: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  sport: z.string().trim().max(80).optional(),
  date: z.string().optional(),
  time: z.string().optional(),
  minPrice: z.coerce.number().min(0).max(100000).optional(),
  maxPrice: z.coerce.number().min(0).max(100000).optional(),
  amenities: z.array(z.string()).optional(),
  sort: z.enum(["recommended", "price_asc", "price_desc", "rating"]).optional(),
  page: z.coerce.number().int().min(1).max(100).optional(),
});

export type FieldSearchInput = z.infer<typeof fieldSearchSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
