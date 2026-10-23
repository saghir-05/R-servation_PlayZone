"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { cancelBooking, createBooking, expireHolds } from "@/lib/booking/service";
import { getCurrentUser, requireUserOrThrow, safeCallbackUrl } from "@/lib/guards";
import { verifyPassword, hashPassword } from "@/lib/password";
import {
  cancelBookingSchema,
  changePasswordSchema,
  profileSchema,
  reviewSchema,
} from "@/lib/validation/schemas";
import { actionErrorMessage, buildQuery, redirectWith } from "@/actions/helpers";
import { isLocale, LOCALE_COOKIE } from "@/lib/i18n";
import { isAppError } from "@/lib/errors";

function safeReturn(value: FormDataEntryValue | null, fallback = "/"): string {
  return safeCallbackUrl(typeof value === "string" ? value : null, fallback);
}

export async function toggleFavoriteAction(formData: FormData) {
  const user = await getCurrentUser();
  const returnTo = safeReturn(formData.get("returnTo"), "/fields");
  if (!user) {
    redirect(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
  }

  const fieldId = String(formData.get("fieldId") ?? "");
  if (!fieldId) redirect(returnTo);

  const existing = await db.favorite.findUnique({
    where: { userId_fieldId: { userId: user.id, fieldId } },
  });

  if (existing) {
    await db.favorite.delete({ where: { id: existing.id } });
  } else {
    await db.favorite.create({ data: { userId: user.id, fieldId } });
  }

  revalidatePath(returnTo);
  redirectWith(returnTo, {
    success: existing ? "Retiré de vos favoris." : "Ajouté à vos favoris.",
  });
}

export async function updateProfileAction(formData: FormData) {
  const user = await requireUserOrThrow();
  const parsed = profileSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone") || "",
    locale: formData.get("locale"),
    currency: formData.get("currency"),
    image: formData.get("image") || "",
  });

  if (!parsed.success) {
    redirectWith("/profile", { error: parsed.error.issues[0]?.message ?? "Données invalides." });
  }

  try {
    await db.user.update({
      where: { id: user.id },
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone || null,
        locale: parsed.data.locale,
        currency: parsed.data.currency,
        image: parsed.data.image || null,
      },
    });
  } catch (error) {
    redirectWith("/profile", { error: actionErrorMessage(error, "Impossible de mettre à jour le profil.") });
  }

  if (isLocale(parsed.data.locale)) {
    const store = await cookies();
    store.set(LOCALE_COOKIE, parsed.data.locale, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  }

  revalidatePath("/profile");
  redirectWith("/profile", { success: "Profil mis à jour." });
}

export async function changePasswordAction(formData: FormData) {
  const user = await requireUserOrThrow();
  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    redirectWith("/profile#security", { error: parsed.error.issues[0]?.message ?? "Données invalides." });
  }

  const row = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!row || !(await verifyPassword(parsed.data.currentPassword, row.passwordHash))) {
    redirectWith("/profile#security", { error: "Le mot de passe actuel est incorrect." });
  }

  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(parsed.data.newPassword) },
  });

  redirectWith("/profile#security", { success: "Mot de passe mis à jour." });
}

export async function cancelBookingAction(formData: FormData) {
  const user = await requireUserOrThrow();
  const returnTo = safeReturn(formData.get("returnTo"), "/my-bookings");
  const parsed = cancelBookingSchema.safeParse({
    bookingId: formData.get("bookingId"),
    reason: formData.get("reason") || undefined,
  });

  if (!parsed.success) {
    redirectWith(returnTo, { error: "Réservation invalide." });
  }

  try {
    await cancelBooking(parsed.data, user);
  } catch (error) {
    redirectWith(returnTo, {
      error: isAppError(error)
        ? error.message
        : actionErrorMessage(error, "Impossible d'annuler cette réservation."),
    });
  }

  revalidatePath("/my-bookings");
  redirectWith(returnTo, { success: "Réservation annulée. Le remboursement éventuel a été traité." });
}

export async function submitReviewAction(formData: FormData) {
  const user = await requireUserOrThrow();
  const returnTo = safeReturn(formData.get("returnTo"), "/my-bookings");
  const parsed = reviewSchema.safeParse({
    bookingId: formData.get("bookingId"),
    rating: formData.get("rating"),
    comment: formData.get("comment") || undefined,
  });

  if (!parsed.success) {
    redirectWith(returnTo, { error: parsed.error.issues[0]?.message ?? "Avis invalide." });
  }

  const booking = await db.booking.findUnique({
    where: { id: parsed.data.bookingId },
    select: { id: true, customerId: true, fieldId: true, status: true, review: { select: { id: true } } },
  });

  if (!booking || booking.customerId !== user.id) {
    redirectWith(returnTo, { error: "Réservation introuvable." });
  }
  if (booking.status !== "COMPLETED" && booking.status !== "CONFIRMED") {
    redirectWith(returnTo, { error: "Vous pourrez laisser un avis après votre match." });
  }

  await db.review.upsert({
    where: { bookingId: booking.id },
    update: { rating: parsed.data.rating, comment: parsed.data.comment ?? null },
    create: {
      bookingId: booking.id,
      fieldId: booking.fieldId,
      userId: user.id,
      rating: parsed.data.rating,
      comment: parsed.data.comment ?? null,
    },
  });

  revalidatePath(returnTo);
  redirectWith(returnTo, { success: "Merci pour votre avis !" });
}

export async function markNotificationsReadAction() {
  const user = await requireUserOrThrow();
  await db.notification.updateMany({
    where: { userId: user.id, channel: "IN_APP", readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/profile");
}

/** Server-side entry point kept for progressive enhancement / API reuse. */
export async function createBookingAction(input: unknown) {
  const user = await requireUserOrThrow();
  const result = await createBooking(input, user);
  return result;
}

export async function runExpireHoldsAction() {
  await requireUserOrThrow();
  const count = await expireHolds();
  return { expired: count, query: buildQuery({ expired: count }) };
}
