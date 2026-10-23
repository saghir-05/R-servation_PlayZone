/**
 * Application roles.
 *
 * Kept as a local union (instead of importing the Prisma enum) so that the
 * Edge middleware can share the Auth.js config without bundling Prisma.
 */
export const APP_ROLES = ["CUSTOMER", "OWNER", "STAFF", "SUPER_ADMIN"] as const;

export type AppRole = (typeof APP_ROLES)[number];

export const ROLE_LABELS: Record<AppRole, string> = {
  CUSTOMER: "Client",
  OWNER: "Gérant",
  STAFF: "Équipe",
  SUPER_ADMIN: "Administrateur",
};

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && (APP_ROLES as readonly string[]).includes(value);
}

export function isManagementRole(role: AppRole | undefined | null): boolean {
  return role === "OWNER" || role === "STAFF";
}
