import type { NextAuthConfig } from "next-auth";
import type { AppRole } from "@/lib/roles";

/**
 * Edge-safe Auth.js configuration: no Prisma, no Node-only imports.
 * The Credentials provider lives in src/lib/auth.ts (Node runtime).
 */
export const authConfig = {
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.role = (user as { role?: AppRole }).role ?? "CUSTOMER";
        token.ownerId = (user as { ownerId?: string | null }).ownerId ?? null;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = (token.uid as string | undefined) ?? session.user.id;
        session.user.role = (token.role as AppRole | undefined) ?? "CUSTOMER";
        session.user.ownerId = (token.ownerId as string | null | undefined) ?? null;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
