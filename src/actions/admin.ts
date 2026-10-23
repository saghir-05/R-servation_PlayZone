"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdminOrThrow } from "@/lib/guards";
import {
  couponSchema,
  ownerVerificationSchema,
  platformSettingsSchema,
  userRoleSchema,
} from "@/lib/validation/schemas";
import { writeAudit } from "@/lib/audit";
import { actionErrorMessage, redirectWith } from "@/actions/helpers";
import { finalizeRefund } from "@/lib/payments/service";
import { SETTING_KEYS, setSetting } from "@/lib/settings";
import { isAppError } from "@/lib/errors";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function optionalNumber(formData: FormData, name: string): number | undefined {
  const value = text(formData, name);
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

const facilityModerationSchema = z.object({
  facilityId: z.string().min(1),
  status: z.enum(["DRAFT", "PENDING_REVIEW", "PUBLISHED", "PAUSED", "SUSPENDED"]),
});

const bookingStatusSchema = z.object({
  bookingId: z.string().min(1),
  status: z.enum(["COMPLETED", "NO_SHOW"]),
});

const commissionSchema = z.object({
  commissionId: z.string().min(1),
  status: z.enum(["PENDING", "INVOICED", "PAID"]),
});

const ownerCommissionSchema = z.object({
  ownerId: z.string().min(1),
  rate: z.coerce.number().min(0, "Taux invalide.").max(50, "Le taux ne peut pas dépasser 50 %."),
});

export async function reviewOwnerAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const parsed = ownerVerificationSchema.safeParse({
    ownerId: formData.get("ownerId"),
    decision: formData.get("decision"),
    note: formData.get("note") || undefined,
  });
  if (!parsed.success) {
    redirectWith("/admin/owners", { error: parsed.error.issues[0]?.message ?? "Décision invalide." });
  }

  const { ownerId, decision, note } = parsed.data;

  try {
    const owner = await db.ownerProfile.findUnique({
      where: { id: ownerId },
      include: { user: { select: { email: true } } },
    });
    if (!owner) throw new Error("Dossier gérant introuvable.");

    await db.$transaction(async (tx) => {
      await tx.ownerProfile.update({
        where: { id: ownerId },
        data: {
          status: decision,
          verifiedAt: decision === "VERIFIED" ? new Date() : null,
          rejectionNote: decision === "REJECTED" ? note ?? "Dossier incomplet." : null,
        },
      });

      if (decision === "VERIFIED") {
        await tx.facility.updateMany({
          where: { ownerId, status: { in: ["DRAFT", "PENDING_REVIEW"] } },
          data: { status: "PUBLISHED" },
        });
        await tx.field.updateMany({
          where: { facility: { ownerId }, status: "DRAFT" },
          data: { status: "PUBLISHED" },
        });
      }

      if (decision === "SUSPENDED") {
        await tx.facility.updateMany({
          where: { ownerId, status: "PUBLISHED" },
          data: { status: "SUSPENDED" },
        });
        await tx.field.updateMany({
          where: { facility: { ownerId }, status: "PUBLISHED" },
          data: { status: "PAUSED" },
        });
      }

      await writeAudit(tx, {
        actorId: admin.id,
        actorEmail: admin.email,
        action: `OWNER_${decision}`,
        entityType: "OwnerProfile",
        entityId: ownerId,
        metadata: { businessName: owner.businessName, ownerEmail: owner.user.email, note: note ?? null },
      });
    });
  } catch (error) {
    redirectWith("/admin/owners", { error: actionErrorMessage(error, "Impossible de traiter ce dossier.") });
  }

  revalidatePath("/admin");
  revalidatePath("/admin/owners");
  revalidatePath("/admin/facilities");
  redirectWith("/admin/owners", {
    success:
      decision === "VERIFIED"
        ? "Gérant vérifié. Ses établissements ont été publiés."
        : decision === "SUSPENDED"
          ? "Compte gérant suspendu et annonces retirées."
          : "Dossier gérant refusé.",
  });
}

export async function updateOwnerCommissionAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const parsed = ownerCommissionSchema.safeParse({
    ownerId: formData.get("ownerId"),
    rate: formData.get("rate"),
  });
  if (!parsed.success) {
    redirectWith("/admin/owners", { error: parsed.error.issues[0]?.message ?? "Taux invalide." });
  }

  try {
    const owner = await db.ownerProfile.findUnique({ where: { id: parsed.data.ownerId } });
    if (!owner) throw new Error("Gérant introuvable.");
    await db.ownerProfile.update({
      where: { id: owner.id },
      data: { commissionRate: parsed.data.rate.toFixed(2) },
    });
    await writeAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "OWNER_COMMISSION_UPDATED",
      entityType: "OwnerProfile",
      entityId: owner.id,
      metadata: { rate: parsed.data.rate },
    });
  } catch (error) {
    redirectWith("/admin/owners", { error: actionErrorMessage(error, "Impossible de modifier la commission.") });
  }

  revalidatePath("/admin/owners");
  redirectWith("/admin/owners", { success: "Taux de commission mis à jour." });
}

export async function moderateFacilityAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const parsed = facilityModerationSchema.safeParse({
    facilityId: formData.get("facilityId"),
    status: formData.get("status"),
  });
  if (!parsed.success) {
    redirectWith("/admin/facilities", { error: "Statut invalide." });
  }

  try {
    const facility = await db.facility.findUnique({ where: { id: parsed.data.facilityId } });
    if (!facility) throw new Error("Établissement introuvable.");

    await db.$transaction(async (tx) => {
      await tx.facility.update({ where: { id: facility.id }, data: { status: parsed.data.status } });
      if (parsed.data.status === "SUSPENDED" || parsed.data.status === "PAUSED") {
        await tx.field.updateMany({
          where: { facilityId: facility.id, status: "PUBLISHED" },
          data: { status: "PAUSED" },
        });
      }
      if (parsed.data.status === "PUBLISHED") {
        await tx.field.updateMany({
          where: { facilityId: facility.id, status: "PAUSED" },
          data: { status: "PUBLISHED" },
        });
      }
      await writeAudit(tx, {
        actorId: admin.id,
        actorEmail: admin.email,
        action: "FACILITY_MODERATED",
        entityType: "Facility",
        entityId: facility.id,
        metadata: { status: parsed.data.status, name: facility.name },
      });
    });
  } catch (error) {
    redirectWith("/admin/facilities", { error: actionErrorMessage(error, "Impossible de modérer cet établissement.") });
  }

  revalidatePath("/admin");
  revalidatePath("/admin/facilities");
  redirectWith("/admin/facilities", { success: "Statut de l'établissement mis à jour." });
}

export async function toggleFacilityFeaturedAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const facilityId = text(formData, "facilityId");
  try {
    const facility = await db.facility.findUnique({ where: { id: facilityId } });
    if (!facility) throw new Error("Établissement introuvable.");
    await db.facility.update({ where: { id: facility.id }, data: { isFeatured: !facility.isFeatured } });
    await writeAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: facility.isFeatured ? "FACILITY_UNFEATURED" : "FACILITY_FEATURED",
      entityType: "Facility",
      entityId: facility.id,
    });
  } catch (error) {
    redirectWith("/admin/facilities", { error: actionErrorMessage(error, "Impossible de modifier la mise en avant.") });
  }

  revalidatePath("/admin/facilities");
  revalidatePath("/");
  redirectWith("/admin/facilities", { success: "Mise en avant mise à jour." });
}

export async function updateBookingStatusAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const parsed = bookingStatusSchema.safeParse({
    bookingId: formData.get("bookingId"),
    status: formData.get("status"),
  });
  if (!parsed.success) {
    redirectWith("/admin/bookings", { error: "Statut invalide." });
  }

  try {
    const booking = await db.booking.findUnique({
      where: { id: parsed.data.bookingId },
      include: { field: { include: { facility: { select: { name: true } } } } },
    });
    if (!booking) throw new Error("Réservation introuvable.");
    if (["CANCELLED", "EXPIRED"].includes(booking.status)) {
      throw new Error("Cette réservation est déjà annulée ou expirée.");
    }

    await db.booking.update({
      where: { id: booking.id },
      data: {
        status: parsed.data.status,
        completedAt: parsed.data.status === "COMPLETED" ? new Date() : booking.completedAt,
      },
    });
    await writeAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "BOOKING_STATUS_CHANGED",
      entityType: "Booking",
      entityId: booking.id,
      metadata: { status: parsed.data.status, reference: booking.reference },
    });
  } catch (error) {
    redirectWith("/admin/bookings", { error: actionErrorMessage(error, "Impossible de modifier la réservation.") });
  }

  revalidatePath("/admin/bookings");
  redirectWith("/admin/bookings", { success: "Statut de la réservation mis à jour." });
}

export async function setUserRoleAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const parsed = userRoleSchema.safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    redirectWith("/admin/customers", { error: "Rôle invalide." });
  }

  try {
    const target = await db.user.findUnique({
      where: { id: parsed.data.userId },
      include: { ownerProfile: { select: { id: true } } },
    });
    if (!target) throw new Error("Utilisateur introuvable.");
    if (target.id === admin.id) throw new Error("Vous ne pouvez pas modifier votre propre rôle.");
    if (target.ownerProfile && parsed.data.role !== "OWNER") {
      throw new Error("Un gérant possédant un profil ne peut pas être rétrogradé. Suspendez son compte à la place.");
    }

    await db.user.update({ where: { id: target.id }, data: { role: parsed.data.role } });
    await writeAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "USER_ROLE_CHANGED",
      entityType: "User",
      entityId: target.id,
      metadata: { from: target.role, to: parsed.data.role, email: target.email },
    });
  } catch (error) {
    redirectWith("/admin/customers", { error: actionErrorMessage(error, "Impossible de modifier le rôle.") });
  }

  revalidatePath("/admin/customers");
  redirectWith("/admin/customers", { success: "Rôle utilisateur mis à jour." });
}

export async function toggleUserActiveAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const userId = text(formData, "userId");

  try {
    const target = await db.user.findUnique({ where: { id: userId } });
    if (!target) throw new Error("Utilisateur introuvable.");
    if (target.id === admin.id) throw new Error("Vous ne pouvez pas désactiver votre propre compte.");

    await db.user.update({ where: { id: target.id }, data: { isActive: !target.isActive } });
    await writeAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: target.isActive ? "USER_DISABLED" : "USER_ENABLED",
      entityType: "User",
      entityId: target.id,
      metadata: { email: target.email },
    });
  } catch (error) {
    redirectWith("/admin/customers", { error: actionErrorMessage(error, "Impossible de modifier le compte.") });
  }

  revalidatePath("/admin/customers");
  redirectWith("/admin/customers", { success: "Statut du compte mis à jour." });
}

export async function saveCouponAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const couponId = text(formData, "couponId");
  const rawStartsAt = text(formData, "startsAt");
  const rawEndsAt = text(formData, "endsAt");

  const parsed = couponSchema.safeParse({
    code: formData.get("code"),
    type: formData.get("type"),
    value: formData.get("value"),
    minAmount: optionalNumber(formData, "minAmount"),
    maxDiscount: optionalNumber(formData, "maxDiscount"),
    startsAt: rawStartsAt || undefined,
    endsAt: rawEndsAt || undefined,
    maxRedemptions: optionalNumber(formData, "maxRedemptions"),
    perCustomerLimit: formData.get("perCustomerLimit") || 1,
    ownerId: formData.get("ownerId") || undefined,
    fieldId: formData.get("fieldId") || undefined,
    description: formData.get("description") || undefined,
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) {
    redirectWith("/admin/promotions", { error: parsed.error.issues[0]?.message ?? "Code promotionnel invalide." });
  }

  const data = parsed.data;

  try {
    const values = {
      code: data.code,
      type: data.type,
      value: data.value.toFixed(2),
      minAmount: data.minAmount !== undefined ? data.minAmount.toFixed(2) : null,
      maxDiscount: data.maxDiscount !== undefined ? data.maxDiscount.toFixed(2) : null,
      startsAt: rawStartsAt ? new Date(`${rawStartsAt}T00:00:00Z`) : null,
      endsAt: rawEndsAt ? new Date(`${rawEndsAt}T23:59:59Z`) : null,
      maxRedemptions: data.maxRedemptions ?? null,
      perCustomerLimit: data.perCustomerLimit,
      ownerId: data.ownerId || null,
      fieldId: data.fieldId || null,
      description: data.description ?? null,
      isActive: data.isActive,
    };

    if (couponId) {
      const existing = await db.coupon.findUnique({ where: { id: couponId } });
      if (!existing) throw new Error("Code promotionnel introuvable.");
      await db.coupon.update({ where: { id: couponId }, data: values });
    } else {
      const duplicate = await db.coupon.findUnique({ where: { code: data.code } });
      if (duplicate) throw new Error("Ce code existe déjà.");
      await db.coupon.create({ data: { ...values, currency: "MAD" } });
    }

    await writeAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: couponId ? "COUPON_UPDATED" : "COUPON_CREATED",
      entityType: "Coupon",
      entityId: couponId || data.code,
      metadata: { code: data.code, type: data.type, value: data.value, isActive: data.isActive },
    });
  } catch (error) {
    redirectWith("/admin/promotions", { error: actionErrorMessage(error, "Impossible d'enregistrer le code.") });
  }

  revalidatePath("/admin/promotions");
  redirectWith("/admin/promotions", { success: couponId ? "Code promotionnel mis à jour." : "Code promotionnel créé." });
}

export async function toggleCouponAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const couponId = text(formData, "couponId");

  try {
    const coupon = await db.coupon.findUnique({ where: { id: couponId } });
    if (!coupon) throw new Error("Code promotionnel introuvable.");
    await db.coupon.update({ where: { id: coupon.id }, data: { isActive: !coupon.isActive } });
    await writeAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: coupon.isActive ? "COUPON_DISABLED" : "COUPON_ENABLED",
      entityType: "Coupon",
      entityId: coupon.id,
      metadata: { code: coupon.code },
    });
  } catch (error) {
    redirectWith("/admin/promotions", { error: actionErrorMessage(error, "Impossible de modifier ce code.") });
  }

  revalidatePath("/admin/promotions");
  redirectWith("/admin/promotions", { success: "Code promotionnel mis à jour." });
}

export async function deleteCouponAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const couponId = text(formData, "couponId");

  try {
    const coupon = await db.coupon.findUnique({
      where: { id: couponId },
      include: { _count: { select: { redemptions: true } } },
    });
    if (!coupon) throw new Error("Code promotionnel introuvable.");
    if (coupon._count.redemptions > 0) {
      throw new Error("Ce code a déjà été utilisé : désactivez-le au lieu de le supprimer.");
    }
    await db.coupon.delete({ where: { id: coupon.id } });
    await writeAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "COUPON_DELETED",
      entityType: "Coupon",
      entityId: coupon.id,
      metadata: { code: coupon.code },
    });
  } catch (error) {
    redirectWith("/admin/promotions", { error: actionErrorMessage(error, "Impossible de supprimer ce code.") });
  }

  revalidatePath("/admin/promotions");
  redirectWith("/admin/promotions", { success: "Code promotionnel supprimé." });
}

export async function processRefundAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const refundId = text(formData, "refundId");

  try {
    const refund = await db.refund.findUnique({ where: { id: refundId } });
    if (!refund) throw new Error("Remboursement introuvable.");
    if (refund.status === "PROCESSED") throw new Error("Ce remboursement est déjà traité.");
    await finalizeRefund(refund.id, { id: admin.id, email: admin.email });
  } catch (error) {
    redirectWith("/admin/refunds", {
      error: isAppError(error) ? error.message : actionErrorMessage(error, "Impossible de traiter ce remboursement."),
    });
  }

  revalidatePath("/admin/refunds");
  revalidatePath("/admin/payments");
  redirectWith("/admin/refunds", { success: "Remboursement traité." });
}

export async function rejectRefundAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const refundId = text(formData, "refundId");
  const reason = text(formData, "reason") || "Demande rejetée par l'administration.";

  try {
    const refund = await db.refund.findUnique({
      where: { id: refundId },
      include: { booking: { select: { reference: true, customerId: true } } },
    });
    if (!refund) throw new Error("Remboursement introuvable.");
    if (refund.status === "PROCESSED") throw new Error("Un remboursement traité ne peut pas être rejeté.");
    if (refund.status === "REJECTED") throw new Error("Ce remboursement est déjà rejeté.");

    await db.$transaction(async (tx) => {
      await tx.refund.update({
        where: { id: refund.id },
        data: { status: "REJECTED", reason: `${refund.reason ?? ""} — ${reason}`.slice(0, 300) },
      });
      await tx.notification.create({
        data: {
          userId: refund.booking.customerId,
          bookingId: refund.bookingId,
          channel: "IN_APP",
          status: "SENT",
          title: "Demande de remboursement examinée",
          body: `Votre demande pour la réservation ${refund.booking.reference} n'a pas été acceptée. Motif : ${reason}`,
          sentAt: new Date(),
        },
      });
      await writeAudit(tx, {
        actorId: admin.id,
        actorEmail: admin.email,
        action: "REFUND_REJECTED",
        entityType: "Refund",
        entityId: refund.id,
        metadata: { reason },
      });
    });
  } catch (error) {
    redirectWith("/admin/refunds", { error: actionErrorMessage(error, "Impossible de rejeter ce remboursement.") });
  }

  revalidatePath("/admin/refunds");
  redirectWith("/admin/refunds", { success: "Demande de remboursement rejetée." });
}

export async function settleCommissionAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const parsed = commissionSchema.safeParse({
    commissionId: formData.get("commissionId"),
    status: formData.get("status"),
  });
  if (!parsed.success) {
    redirectWith("/admin/payments", { error: "Statut de commission invalide." });
  }

  try {
    const commission = await db.commission.findUnique({ where: { id: parsed.data.commissionId } });
    if (!commission) throw new Error("Commission introuvable.");
    await db.commission.update({
      where: { id: commission.id },
      data: {
        status: parsed.data.status,
        settledAt: parsed.data.status === "PAID" ? new Date() : commission.settledAt,
      },
    });
    await writeAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "COMMISSION_STATUS_CHANGED",
      entityType: "Commission",
      entityId: commission.id,
      metadata: { status: parsed.data.status, bookingId: commission.bookingId },
    });
  } catch (error) {
    redirectWith("/admin/payments", { error: actionErrorMessage(error, "Impossible de modifier la commission.") });
  }

  revalidatePath("/admin/payments");
  redirectWith("/admin/payments", { success: "Statut de la commission mis à jour." });
}

export async function savePlatformSettingsAction(formData: FormData) {
  const admin = await requireAdminOrThrow();
  const parsed = platformSettingsSchema.safeParse({
    commissionRate: formData.get("commissionRate"),
    holdMinutes: formData.get("holdMinutes"),
    maxAdvanceDays: formData.get("maxAdvanceDays"),
    currency: formData.get("currency"),
    supportEmail: formData.get("supportEmail"),
  });
  if (!parsed.success) {
    redirectWith("/admin/settings", { error: parsed.error.issues[0]?.message ?? "Réglages invalides." });
  }

  try {
    const settings = parsed.data;
    await db.$transaction(async (tx) => {
      const entries: [string, string][] = [
        [SETTING_KEYS.commissionRate, String(settings.commissionRate)],
        [SETTING_KEYS.holdMinutes, String(settings.holdMinutes)],
        [SETTING_KEYS.maxAdvanceDays, String(settings.maxAdvanceDays)],
        [SETTING_KEYS.currency, settings.currency],
        [SETTING_KEYS.supportEmail, settings.supportEmail],
      ];
      for (const [key, value] of entries) {
        await tx.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
      }
      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          actorEmail: admin.email,
          action: "PLATFORM_SETTINGS_UPDATED",
          entityType: "Setting",
          metadata: JSON.parse(JSON.stringify(settings)),
        },
      });
    });
  } catch (error) {
    redirectWith("/admin/settings", { error: actionErrorMessage(error, "Impossible d'enregistrer les réglages.") });
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin");
  redirectWith("/admin/settings", { success: "Réglages de la plateforme enregistrés." });
}

/** Kept for callers that need to seed an explicit setting outside the form. */
export async function setPlatformSettingAction(key: string, value: string) {
  await requireAdminOrThrow();
  await setSetting(key, value);
  revalidatePath("/admin/settings");
}
