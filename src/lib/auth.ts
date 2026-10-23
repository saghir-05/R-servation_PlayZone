import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { authConfig } from "@/lib/auth.config";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { rateLimit } from "@/lib/rate-limit";

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});

// A valid bcrypt hash used to equalize response time when the account does not
// exist, so login cannot be used to enumerate e-mail addresses.
const DUMMY_HASH = "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "E-mail et mot de passe",
      credentials: {
        email: { label: "E-mail", type: "email" },
        password: { label: "Mot de passe", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;

        // Coarse protection against credential stuffing. In production put the
        // limiter in Redis so it is shared between instances.
        const limit = rateLimit(`login:${email}`, 10, 10 * 60_000);
        if (!limit.allowed) return null;

        const user = await db.user.findUnique({
          where: { email },
          include: {
            ownerProfile: { select: { id: true, status: true } },
            staffMemberships: { where: { isActive: true }, select: { ownerId: true }, take: 1 },
          },
        });

        if (!user || !user.isActive) {
          await verifyPassword(password, DUMMY_HASH);
          return null;
        }

        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) return null;

        const ownerId = user.ownerProfile?.id ?? user.staffMemberships[0]?.ownerId ?? null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
          ownerId,
        };
      },
    }),
  ],
  events: {
    async signIn({ user }) {
      if (!user.id) return;
      try {
        await db.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });
      } catch {
        // Login must not fail because of a telemetry write.
      }
    },
  },
});
