import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "@/lib/errors";
import type { AppRole } from "@/lib/roles";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  image: string | null;
  role: Role;
  locale: string;
  currency: string;
  ownerId: string | null;
  ownerStatus: "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED" | null;
  ownerName: string | null;
};

/**
 * Resolves the session against the database on every request. A JWT alone is
 * never trusted for authorization: it may be stale after a role change or an
 * account suspension.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    include: {
      ownerProfile: { select: { id: true, status: true, businessName: true } },
      staffMemberships: {
        where: { isActive: true },
        select: { ownerId: true, owner: { select: { status: true, businessName: true } } },
        take: 1,
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!user || !user.isActive) return null;

  const membership = user.staffMemberships[0];
  const ownerId = user.ownerProfile?.id ?? membership?.ownerId ?? null;
  const ownerStatus = user.ownerProfile?.status ?? membership?.owner.status ?? null;
  const ownerName = user.ownerProfile?.businessName ?? membership?.owner.businessName ?? null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    image: user.image,
    role: user.role,
    locale: user.locale,
    currency: user.currency,
    ownerId,
    ownerStatus,
    ownerName,
  };
}

export function safeCallbackUrl(value: string | null | undefined, fallback = "/"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}

export async function requireUser(callbackUrl = "/"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  return user;
}

export async function requireRole(allowed: AppRole[], callbackUrl = "/"): Promise<CurrentUser> {
  const user = await requireUser(callbackUrl);
  if (!allowed.includes(user.role as AppRole)) {
    redirect("/forbidden");
  }
  return user;
}

/** Owner and staff members. A SUPER_ADMIN uses /admin instead. */
export async function requireOwner(callbackUrl = "/owner"): Promise<CurrentUser> {
  const user = await requireRole(["OWNER", "STAFF"], callbackUrl);
  if (!user.ownerId) {
    redirect("/forbidden?reason=no-owner-profile");
  }
  return user;
}

export async function requireAdmin(callbackUrl = "/admin"): Promise<CurrentUser> {
  return requireRole(["SUPER_ADMIN"], callbackUrl);
}

/** API/Server Action variant: throws instead of redirecting. */
export async function requireUserOrThrow(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function requireOwnerOrThrow(): Promise<CurrentUser> {
  const user = await requireUserOrThrow();
  if ((user.role !== "OWNER" && user.role !== "STAFF") || !user.ownerId) {
    throw new ForbiddenError("Accès réservé aux gérants.");
  }
  return user;
}

export async function requireAdminOrThrow(): Promise<CurrentUser> {
  const user = await requireUserOrThrow();
  if (user.role !== "SUPER_ADMIN") throw new ForbiddenError("Accès réservé aux administrateurs.");
  return user;
}

/**
 * IDOR guard for facilities. The owner scope always comes from the database,
 * never from a hidden form field.
 */
export async function assertFacilityAccess(user: CurrentUser, facilityId: string) {
  if (!user.ownerId) throw new ForbiddenError("Aucun profil gérant.");
  const facility = await db.facility.findFirst({
    where: { id: facilityId, ownerId: user.ownerId },
    select: { id: true, ownerId: true, name: true, status: true, timezone: true, currency: true },
  });
  if (!facility) throw new NotFoundError("Établissement introuvable.");
  return facility;
}

export async function assertFieldAccess(user: CurrentUser, fieldId: string) {
  if (!user.ownerId) throw new ForbiddenError("Aucun profil gérant.");
  const field = await db.field.findFirst({
    where: { id: fieldId, facility: { ownerId: user.ownerId } },
    include: {
      facility: { select: { id: true, name: true, status: true, timezone: true, currency: true } },
    },
  });
  if (!field) throw new NotFoundError("Terrain introuvable.");
  return field;
}

export function canManageBooking(
  user: CurrentUser,
  booking: { customerId: string; field: { facility: { ownerId: string } } },
): boolean {
  if (user.role === "SUPER_ADMIN") return true;
  if (booking.customerId === user.id) return true;
  if (user.ownerId && booking.field.facility.ownerId === user.ownerId) return true;
  return false;
}
