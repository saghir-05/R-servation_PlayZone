"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireOwnerOrThrow, assertFacilityAccess, assertFieldAccess } from "@/lib/guards";
import {
  createFacilityFieldSchema,
  createFieldSchema,
  updateFacilitySchema,
  updateFieldSchema,
  openingHoursSchema,
  availabilityExceptionSchema,
  pricingRuleSchema,
  manualBookingSchema,
  recordPaymentSchema,
  refundSchema,
} from "@/lib/validation/schemas";
import { createManualBooking } from "@/lib/booking/service";
import { recordManualPayment, refundPayment } from "@/lib/payments/service";
import { writeAudit } from "@/lib/audit";
import { actionErrorMessage, redirectWith } from "@/actions/helpers";
import { zonedMinutesToUtc, shiftDateKey, timeToMinutes } from "@/lib/dates";
import { isAppError } from "@/lib/errors";

function formObject(formData: FormData) {
  return Object.fromEntries(formData.entries());
}

function checked(formData: FormData, name: string): boolean {
  const value = formData.get(name);
  return value === "on" || value === "true" || value === "1";
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

async function uniqueFacilitySlug(base: string): Promise<string> {
  const root = slugify(base) || "etablissement";
  for (let index = 0; index < 50; index += 1) {
    const candidate = index === 0 ? root : `${root}-${index + 1}`;
    const exists = await db.facility.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

async function uniqueFieldSlug(facilityId: string, base: string): Promise<string> {
  const root = slugify(base) || "terrain";
  for (let index = 0; index < 50; index += 1) {
    const candidate = index === 0 ? root : `${root}-${index + 1}`;
    const exists = await db.field.findUnique({
      where: { facilityId_slug: { facilityId, slug: candidate } },
      select: { id: true },
    });
    if (!exists) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

function decimals(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value.toFixed(2));
}

export async function createFacilityWithFieldAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const raw = formObject(formData);

  const parsed = createFacilityFieldSchema.safeParse({
    ...raw,
    allowPayAtVenue: checked(formData, "allowPayAtVenue"),
    requireDepositOnline: checked(formData, "requireDepositOnline"),
    indoor: checked(formData, "indoor"),
    peakPrice: text(formData, "peakPrice") ? raw.peakPrice : undefined,
    weekendPrice: text(formData, "weekendPrice") ? raw.weekendPrice : undefined,
  });

  if (!parsed.success) {
    redirectWith("/owner/fields/new", {
      error: parsed.error.issues[0]?.message ?? "Vérifiez les informations de l'établissement.",
    });
  }

  const input = parsed.data;

  try {
    const sport = await db.sport.findUnique({ where: { id: input.sportId } });
    if (!sport) redirectWith("/owner/fields/new", { error: "Sport introuvable." });

    const citySlug = slugify(input.city) || "ville";
    const facilitySlug = await uniqueFacilitySlug(input.name);
    const city = await db.city.upsert({
      where: { slug: citySlug },
      update: {},
      create: { name: input.city, slug: citySlug },
    });

    const facility = await db.facility.create({
      data: {
        ownerId: user.ownerId!,
        name: input.name,
        slug: facilitySlug,
        description: input.description ?? null,
        address: input.address,
        city: input.city,
        cityId: city.id,
        region: input.region ?? null,
        postalCode: input.postalCode ?? null,
        phone: input.phone || null,
        email: input.email || null,
        website: input.website || null,
        coverImage: input.coverImage || null,
        rules: input.rules ?? null,
        timezone: input.timezone,
        status: user.ownerStatus === "VERIFIED" ? "PUBLISHED" : "DRAFT",
        cancellationHours: input.cancellationHours,
        minAdvanceMinutes: input.minAdvanceMinutes,
        maxAdvanceDays: input.maxAdvanceDays,
        depositPercent: input.depositPercent,
        allowPayAtVenue: input.allowPayAtVenue,
        requireDepositOnline: input.requireDepositOnline,
        openingHours: {
          create: Array.from({ length: 7 }, (_, dayOfWeek) => ({
            dayOfWeek,
            opensMinute: 8 * 60,
            closesMinute: 23 * 60,
            isClosed: false,
          })),
        },
      },
    });

    const resolvedFieldSlug = await uniqueFieldSlug(facility.id, input.fieldName);

    const field = await db.field.create({
      data: {
        facilityId: facility.id,
        sportId: sport.id,
        name: input.fieldName,
        slug: resolvedFieldSlug,
        description: null,
        surface: input.surface,
        capacity: input.capacity,
        indoor: input.indoor,
        slotMinutes: input.slotMinutes,
        minDurationMinutes: input.minDurationMinutes,
        maxDurationMinutes: input.maxDurationMinutes,
        status: user.ownerStatus === "VERIFIED" ? "PUBLISHED" : "DRAFT",
        pricingRules: {
          create: [
            {
              label: "Tarif standard",
              dayOfWeek: null,
              startMinute: 0,
              endMinute: 1440,
              pricePerHour: decimals(input.basePrice),
              priority: 0,
              isPeak: false,
            },
            ...(input.peakPrice && input.peakPrice > input.basePrice
              ? [
                  {
                    label: "Heures de pointe",
                    dayOfWeek: null,
                    startMinute: 18 * 60,
                    endMinute: 23 * 60,
                    pricePerHour: decimals(input.peakPrice),
                    priority: 10,
                    isPeak: true,
                  },
                ]
              : []),
            ...(input.weekendPrice && input.weekendPrice > input.basePrice
              ? [6, 0].map((dayOfWeek) => ({
                  label: "Week-end",
                  dayOfWeek,
                  startMinute: 0,
                  endMinute: 1440,
                  pricePerHour: decimals(input.weekendPrice!),
                  priority: 20,
                  isPeak: true,
                }))
              : []),
          ],
        },
      },
    });

    await writeAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: "FACILITY_CREATED",
      entityType: "Facility",
      entityId: facility.id,
      metadata: { name: facility.name, fieldId: field.id },
    });

    revalidatePath("/owner");
    revalidatePath("/owner/fields");
    redirectWith("/owner/fields", {
      success: `« ${facility.name} » et son terrain ont été créés. Ajoutez des photos et vérifiez les tarifs.`,
    });
  } catch (error) {
    if (isAppError(error)) throw error;
    redirectWith("/owner/fields/new", {
      error: actionErrorMessage(error, "Impossible de créer l'établissement."),
    });
  }
}

export async function createFieldAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const parsed = createFieldSchema.safeParse({
    ...formObject(formData),
    indoor: checked(formData, "indoor"),
    peakPrice: text(formData, "peakPrice") ? formData.get("peakPrice") : undefined,
    weekendPrice: text(formData, "weekendPrice") ? formData.get("weekendPrice") : undefined,
  });

  if (!parsed.success) {
    redirectWith("/owner/fields/new", {
      error: parsed.error.issues[0]?.message ?? "Vérifiez les informations du terrain.",
      facility: text(formData, "facilityId"),
    });
  }

  const input = parsed.data;

  try {
    const facility = await assertFacilityAccess(user, input.facilityId);
    const sport = await db.sport.findUnique({ where: { id: input.sportId } });
    if (!sport) redirectWith("/owner/fields/new", { error: "Sport introuvable." });

    const slug = await uniqueFieldSlug(facility.id, input.fieldName);

    const field = await db.field.create({
      data: {
        facilityId: facility.id,
        sportId: sport.id,
        name: input.fieldName,
        slug,
        surface: input.surface,
        capacity: input.capacity,
        indoor: input.indoor,
        slotMinutes: input.slotMinutes,
        minDurationMinutes: input.minDurationMinutes,
        maxDurationMinutes: input.maxDurationMinutes,
        status: input.status,
        pricingRules: {
          create: [
            {
              label: "Tarif standard",
              dayOfWeek: null,
              startMinute: 0,
              endMinute: 1440,
              pricePerHour: decimals(input.basePrice),
              currency: facility.currency,
              priority: 0,
            },
            ...(input.peakPrice && input.peakPrice > input.basePrice
              ? [
                  {
                    label: "Heures de pointe",
                    dayOfWeek: null,
                    startMinute: 18 * 60,
                    endMinute: 23 * 60,
                    pricePerHour: decimals(input.peakPrice),
                    currency: facility.currency,
                    priority: 10,
                    isPeak: true,
                  },
                ]
              : []),
            ...(input.weekendPrice && input.weekendPrice > input.basePrice
              ? [6, 0].map((dayOfWeek) => ({
                  label: "Week-end",
                  dayOfWeek,
                  startMinute: 0,
                  endMinute: 1440,
                  pricePerHour: decimals(input.weekendPrice!),
                  currency: facility.currency,
                  priority: 20,
                  isPeak: true,
                }))
              : []),
          ],
        },
      },
    });

    await writeAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: "FIELD_CREATED",
      entityType: "Field",
      entityId: field.id,
      metadata: { facilityId: facility.id, name: field.name },
    });
  } catch (error) {
    redirectWith("/owner/fields/new", {
      error: actionErrorMessage(error, "Impossible de créer le terrain."),
      facility: input.facilityId,
    });
  }

  revalidatePath("/owner/fields");
  redirectWith("/owner/fields", { success: "Terrain ajouté à l'établissement." });
}

export async function updateFacilityAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const parsed = updateFacilitySchema.safeParse({
    ...formObject(formData),
    allowPayAtVenue: checked(formData, "allowPayAtVenue"),
    requireDepositOnline: checked(formData, "requireDepositOnline"),
  });
  if (!parsed.success) {
    redirectWith("/owner/settings", { error: parsed.error.issues[0]?.message ?? "Données invalides." });
  }

  try {
    await assertFacilityAccess(user, parsed.data.facilityId);
    const citySlug = slugify(parsed.data.city) || "ville";

    await db.facility.update({
      where: { id: parsed.data.facilityId },
      data: {
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        address: parsed.data.address,
        city: parsed.data.city,
        region: parsed.data.region ?? null,
        postalCode: parsed.data.postalCode ?? null,
        phone: parsed.data.phone || null,
        email: parsed.data.email || null,
        website: parsed.data.website || null,
        coverImage: parsed.data.coverImage || null,
        rules: parsed.data.rules ?? null,
        timezone: parsed.data.timezone,
        cancellationHours: parsed.data.cancellationHours,
        minAdvanceMinutes: parsed.data.minAdvanceMinutes,
        maxAdvanceDays: parsed.data.maxAdvanceDays,
        depositPercent: parsed.data.depositPercent,
        allowPayAtVenue: parsed.data.allowPayAtVenue,
        requireDepositOnline: parsed.data.requireDepositOnline,
        cityRef: {
          connectOrCreate: {
            where: { slug: citySlug },
            create: { name: parsed.data.city, slug: citySlug },
          },
        },
      },
    });
  } catch (error) {
    redirectWith("/owner/settings", { error: actionErrorMessage(error, "Impossible de mettre à jour l'établissement.") });
  }

  revalidatePath("/owner/settings");
  revalidatePath("/owner/fields");
  redirectWith("/owner/settings", { success: "Établissement mis à jour." });
}

export async function addFieldImageAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const fieldId = text(formData, "fieldId");
  const url = text(formData, "url");
  const alt = text(formData, "alt");

  if (!url || !/^https?:\/\//i.test(url)) {
    redirectWith(`/owner/fields/${fieldId}`, { error: "URL d'image invalide." });
  }

  try {
    const field = await assertFieldAccess(user, fieldId);
    const last = await db.fieldImage.aggregate({
      where: { fieldId: field.id },
      _max: { sortOrder: true },
    });
    await db.fieldImage.create({
      data: {
        fieldId: field.id,
        url,
        alt: alt || `${field.name} — photo`,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
        isCover: (last._max.sortOrder ?? -1) < 0,
      },
    });
  } catch (error) {
    redirectWith(`/owner/fields/${fieldId}`, { error: actionErrorMessage(error, "Impossible d'ajouter la photo.") });
  }

  revalidatePath(`/owner/fields/${fieldId}`);
  redirectWith(`/owner/fields/${fieldId}`, { success: "Photo ajoutée." });
}

export async function deleteFieldImageAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const fieldId = text(formData, "fieldId");
  const imageId = text(formData, "imageId");

  try {
    await assertFieldAccess(user, fieldId);
    await db.fieldImage.deleteMany({ where: { id: imageId, fieldId } });
  } catch (error) {
    redirectWith(`/owner/fields/${fieldId}`, { error: actionErrorMessage(error, "Impossible de supprimer la photo.") });
  }

  revalidatePath(`/owner/fields/${fieldId}`);
  redirectWith(`/owner/fields/${fieldId}`, { success: "Photo supprimée." });
}

export async function updateFieldAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const parsed = updateFieldSchema.safeParse({
    ...formObject(formData),
    indoor: checked(formData, "indoor"),
  });
  if (!parsed.success) {
    redirectWith("/owner/fields", { error: parsed.error.issues[0]?.message ?? "Données invalides." });
  }

  try {
    await assertFieldAccess(user, parsed.data.fieldId);
    await db.field.update({
      where: { id: parsed.data.fieldId },
      data: {
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        sportId: parsed.data.sportId,
        surface: parsed.data.surface,
        capacity: parsed.data.capacity,
        indoor: parsed.data.indoor,
        slotMinutes: parsed.data.slotMinutes,
        minDurationMinutes: parsed.data.minDurationMinutes,
        maxDurationMinutes: parsed.data.maxDurationMinutes,
        status: parsed.data.status,
      },
    });
  } catch (error) {
    redirectWith("/owner/fields", { error: actionErrorMessage(error, "Impossible de mettre à jour le terrain.") });
  }

  revalidatePath("/owner/fields");
  redirectWith("/owner/fields", { success: "Terrain mis à jour." });
}

export async function toggleFieldStatusAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const fieldId = text(formData, "fieldId");
  const next = text(formData, "status");
  if (!fieldId || !["DRAFT", "PUBLISHED", "PAUSED", "MAINTENANCE"].includes(next)) {
    redirectWith("/owner/fields", { error: "Statut invalide." });
  }

  try {
    await assertFieldAccess(user, fieldId);
    await db.field.update({ where: { id: fieldId }, data: { status: next as never } });
    await writeAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: "FIELD_STATUS_CHANGED",
      entityType: "Field",
      entityId: fieldId,
      metadata: { status: next },
    });
  } catch (error) {
    redirectWith("/owner/fields", { error: actionErrorMessage(error, "Impossible de modifier le statut.") });
  }

  revalidatePath("/owner/fields");
  redirectWith("/owner/fields", { success: "Statut du terrain mis à jour." });
}

export async function saveOpeningHoursAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const facilityId = text(formData, "facilityId");

  let facility;
  try {
    facility = await assertFacilityAccess(user, facilityId);
  } catch (error) {
    redirectWith("/owner/availability", { error: actionErrorMessage(error, "Établissement introuvable.") });
  }

  const hours = Array.from({ length: 7 }, (_, dayOfWeek) => {
    const isClosed = checked(formData, `closed-${dayOfWeek}`);
    const opens = text(formData, `opens-${dayOfWeek}`) || "08:00";
    const closes = text(formData, `closes-${dayOfWeek}`) || "23:00";
    return {
      dayOfWeek,
      isClosed,
      opensMinute: timeToMinutes(opens),
      closesMinute: timeToMinutes(closes) || 1440,
    };
  });

  const parsed = openingHoursSchema.safeParse({ facilityId, hours });
  if (!parsed.success) {
    redirectWith("/owner/availability", { error: parsed.error.issues[0]?.message ?? "Horaires invalides." });
  }

  try {
    await db.$transaction(
      parsed.data.hours.map((row) =>
        db.openingHours.upsert({
          where: { facilityId_dayOfWeek: { facilityId, dayOfWeek: row.dayOfWeek } },
          update: {
            opensMinute: row.opensMinute,
            closesMinute: Math.max(row.opensMinute + 30, row.closesMinute),
            isClosed: row.isClosed,
          },
          create: {
            facilityId,
            dayOfWeek: row.dayOfWeek,
            opensMinute: row.opensMinute,
            closesMinute: Math.max(row.opensMinute + 30, row.closesMinute),
            isClosed: row.isClosed,
          },
        }),
      ),
    );
    await writeAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: "OPENING_HOURS_UPDATED",
      entityType: "Facility",
      entityId: facility.id,
    });
  } catch (error) {
    redirectWith("/owner/availability", { error: actionErrorMessage(error, "Impossible d'enregistrer les horaires.") });
  }

  revalidatePath("/owner/availability");
  redirectWith("/owner/availability", { success: "Horaires d'ouverture enregistrés." });
}

export async function createExceptionAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const parsed = availabilityExceptionSchema.safeParse(formObject(formData));
  if (!parsed.success) {
    redirectWith("/owner/availability", { error: parsed.error.issues[0]?.message ?? "Exception invalide." });
  }

  try {
    const facility = await assertFacilityAccess(user, parsed.data.facilityId);
    const timezone = facility.timezone;
    const startDate = parsed.data.date;
    const endDate = parsed.data.endDate || startDate;
    const startTime = parsed.data.startTime || "00:00";
    const endTime = parsed.data.endTime || "23:59";
    const isMultiDay = endDate > startDate;

    let startsAt: Date;
    let endsAt: Date;
    let startMinute: number | null = null;
    let endMinute: number | null = null;

    if (parsed.data.type === "SPECIAL_HOURS" && !isMultiDay) {
      startMinute = timeToMinutes(startTime);
      endMinute = timeToMinutes(endTime) || 1440;
      startsAt = zonedMinutesToUtc(startDate, 0, timezone);
      endsAt = zonedMinutesToUtc(shiftDateKey(startDate, 1), 0, timezone);
    } else if (parsed.data.type === "BLOCKED_SLOT" && !isMultiDay) {
      startMinute = timeToMinutes(startTime);
      endMinute = timeToMinutes(endTime) || 1440;
      startsAt = zonedMinutesToUtc(startDate, startMinute, timezone);
      endsAt = zonedMinutesToUtc(startDate, endMinute, timezone);
    } else {
      startsAt = zonedMinutesToUtc(startDate, 0, timezone);
      endsAt = zonedMinutesToUtc(shiftDateKey(endDate, 1), 0, timezone);
    }

    if (endsAt <= startsAt) {
      redirectWith("/owner/availability", { error: "La date de fin doit être postérieure à la date de début." });
    }

    if (parsed.data.fieldId) {
      await assertFieldAccess(user, parsed.data.fieldId);
    }

    await db.availabilityException.create({
      data: {
        facilityId: facility.id,
        fieldId: parsed.data.fieldId || null,
        type: parsed.data.type,
        startsAt,
        endsAt,
        startMinute,
        endMinute,
        reason: parsed.data.reason ?? null,
        createdById: user.id,
      },
    });

    await writeAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: "EXCEPTION_CREATED",
      entityType: "Facility",
      entityId: facility.id,
      metadata: { type: parsed.data.type, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() },
    });
  } catch (error) {
    redirectWith("/owner/availability", { error: actionErrorMessage(error, "Impossible de créer l'exception.") });
  }

  revalidatePath("/owner/availability");
  revalidatePath("/owner/calendar");
  redirectWith("/owner/availability", { success: "Indisponibilité enregistrée." });
}

export async function deleteExceptionAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const facilityId = text(formData, "facilityId");
  const exceptionId = text(formData, "exceptionId");

  try {
    await assertFacilityAccess(user, facilityId);
    const deleted = await db.availabilityException.deleteMany({
      where: { id: exceptionId, facilityId },
    });
    if (deleted.count === 0) throw new Error("Exception introuvable.");
  } catch (error) {
    redirectWith("/owner/availability", { error: actionErrorMessage(error, "Impossible de supprimer l'exception.") });
  }

  revalidatePath("/owner/availability");
  redirectWith("/owner/availability", { success: "Indisponibilité supprimée." });
}

export async function savePricingRuleAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const parsed = pricingRuleSchema.safeParse({
    ...formObject(formData),
    isPeak: checked(formData, "isPeak"),
  });
  if (!parsed.success) {
    redirectWith("/owner/pricing", { error: parsed.error.issues[0]?.message ?? "Tarif invalide." });
  }

  const data = parsed.data;
  try {
    const field = await assertFieldAccess(user, data.fieldId);
    const startMinute = timeToMinutes(data.startTime);
    const endMinute = timeToMinutes(data.endTime) || 1440;
    const values = {
      label: data.label,
      dayOfWeek: data.dayOfWeek,
      startMinute,
      endMinute,
      pricePerHour: decimals(data.pricePerHour),
      currency: field.facility.currency,
      priority: data.priority,
      isPeak: data.isPeak,
      validFrom: data.validFrom ? new Date(`${data.validFrom}T00:00:00Z`) : null,
      validTo: data.validTo ? new Date(`${data.validTo}T23:59:59Z`) : null,
      isActive: true,
    };

    if (data.ruleId) {
      const existing = await db.pricingRule.findFirst({ where: { id: data.ruleId, fieldId: field.id } });
      if (!existing) redirectWith("/owner/pricing", { error: "Tarif introuvable." });
      await db.pricingRule.update({ where: { id: data.ruleId }, data: values });
    } else {
      await db.pricingRule.create({ data: { ...values, fieldId: field.id } });
    }

    await writeAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: data.ruleId ? "PRICING_RULE_UPDATED" : "PRICING_RULE_CREATED",
      entityType: "PricingRule",
      entityId: data.ruleId || field.id,
      metadata: { fieldId: field.id, label: data.label },
    });
  } catch (error) {
    redirectWith("/owner/pricing", { error: actionErrorMessage(error, "Impossible d'enregistrer le tarif.") });
  }

  revalidatePath("/owner/pricing");
  redirectWith("/owner/pricing", { success: "Grille tarifaire mise à jour." });
}

export async function deletePricingRuleAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const fieldId = text(formData, "fieldId");
  const ruleId = text(formData, "ruleId");

  try {
    await assertFieldAccess(user, fieldId);
    await db.pricingRule.deleteMany({ where: { id: ruleId, fieldId } });
  } catch (error) {
    redirectWith("/owner/pricing", { error: actionErrorMessage(error, "Impossible de supprimer le tarif.") });
  }

  revalidatePath("/owner/pricing");
  redirectWith("/owner/pricing", { success: "Tarif supprimé." });
}

export async function createManualBookingAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const parsed = manualBookingSchema.safeParse({
    ...formObject(formData),
    markPaid: checked(formData, "markPaid"),
  });
  if (!parsed.success) {
    redirectWith("/owner/calendar", { error: parsed.error.issues[0]?.message ?? "Réservation invalide." });
  }

  try {
    const field = await assertFieldAccess(user, parsed.data.fieldId);
    const result = await createManualBooking(parsed.data, user);
    revalidatePath("/owner/calendar");
    revalidatePath("/owner/bookings");
    redirectWith("/owner/calendar", {
      success: `Réservation ${result.reference} créée pour ${field.name}.`,
      date: parsed.data.date,
    });
  } catch (error) {
    redirectWith("/owner/calendar", {
      error: isAppError(error) ? error.message : actionErrorMessage(error, "Impossible de créer la réservation."),
      date: parsed.data.date,
    });
  }
}

export async function recordPaymentAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const parsed = recordPaymentSchema.safeParse(formObject(formData));
  if (!parsed.success) {
    redirectWith("/owner/payments", { error: parsed.error.issues[0]?.message ?? "Paiement invalide." });
    return;
  }

  try {
    await recordManualPayment(
      {
        bookingId: parsed.data.bookingId,
        amount: parsed.data.amount,
        method: parsed.data.method,
        reference: parsed.data.reference ?? null,
      },
      user,
    );
  } catch (error) {
    redirectWith("/owner/payments", { error: actionErrorMessage(error, "Impossible d'enregistrer le paiement.") });
  }

  revalidatePath("/owner/payments");
  revalidatePath("/owner/bookings");
  redirectWith("/owner/payments", { success: "Paiement enregistré." });
}

export async function refundPaymentAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const parsed = refundSchema.safeParse(formObject(formData));
  if (!parsed.success) {
    redirectWith("/owner/payments", { error: parsed.error.issues[0]?.message ?? "Remboursement invalide." });
    return;
  }

  try {
    await refundPayment(
      { paymentId: parsed.data.paymentId, amount: parsed.data.amount, reason: parsed.data.reason },
      user,
    );
  } catch (error) {
    redirectWith("/owner/payments", { error: actionErrorMessage(error, "Impossible de rembourser ce paiement.") });
  }

  revalidatePath("/owner/payments");
  redirectWith("/owner/payments", { success: "Remboursement traité." });
}

export async function updateOwnerProfileAction(formData: FormData) {
  const user = await requireOwnerOrThrow();
  const businessName = text(formData, "businessName");
  const legalName = text(formData, "legalName");
  const taxId = text(formData, "taxId");
  const phone = text(formData, "phone");
  const city = text(formData, "city");
  const address = text(formData, "address");
  const description = text(formData, "description");
  const payoutIban = text(formData, "payoutIban");

  if (businessName.length < 2) {
    redirectWith("/owner/settings", { error: "Le nom de l'établissement est requis." });
  }

  try {
    await db.ownerProfile.update({
      where: { id: user.ownerId! },
      data: {
        businessName,
        legalName: legalName || null,
        taxId: taxId || null,
        phone: phone || null,
        city: city || null,
        address: address || null,
        description: description || null,
        payoutIban: payoutIban || null,
      },
    });
    await writeAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: "OWNER_PROFILE_UPDATED",
      entityType: "OwnerProfile",
      entityId: user.ownerId,
    });
  } catch (error) {
    redirectWith("/owner/settings", { error: actionErrorMessage(error, "Impossible de mettre à jour le profil gérant.") });
  }

  revalidatePath("/owner/settings");
  redirectWith("/owner/settings", { success: "Profil gérant mis à jour." });
}
