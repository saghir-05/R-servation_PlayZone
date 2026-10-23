import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";
import type { AppRole } from "@/lib/roles";

const { auth } = NextAuth(authConfig);

function isRole(value: unknown): value is AppRole {
  return value === "CUSTOMER" || value === "OWNER" || value === "STAFF" || value === "SUPER_ADMIN";
}

function homeFor(role: AppRole): string {
  if (role === "SUPER_ADMIN") return "/admin";
  if (role === "OWNER" || role === "STAFF") return "/owner";
  return "/";
}

export default auth((request) => {
  const { nextUrl } = request;
  const pathname = nextUrl.pathname;
  const session = request.auth;
  const role = isRole(session?.user?.role) ? session.user.role : undefined;

  const isAuthPage = pathname === "/login" || pathname === "/register";
  if (isAuthPage && session?.user) {
    return NextResponse.redirect(new URL(homeFor(role ?? "CUSTOMER"), nextUrl));
  }

  const isCustomerArea =
    pathname.startsWith("/my-bookings") ||
    pathname.startsWith("/profile") ||
    pathname.startsWith("/favorites") ||
    pathname.startsWith("/booking");

  const isOwnerArea = pathname.startsWith("/owner");
  const isAdminArea = pathname.startsWith("/admin");

  if (!isCustomerArea && !isOwnerArea && !isAdminArea) {
    return NextResponse.next();
  }

  if (!session?.user) {
    const login = new URL("/login", nextUrl);
    login.searchParams.set("callbackUrl", pathname + nextUrl.search);
    return NextResponse.redirect(login);
  }

  if (isAdminArea && role !== "SUPER_ADMIN") {
    return NextResponse.redirect(new URL("/forbidden", nextUrl));
  }

  if (isOwnerArea && role !== "OWNER" && role !== "STAFF") {
    return NextResponse.redirect(new URL(role === "SUPER_ADMIN" ? "/admin" : "/forbidden", nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/login",
    "/register",
    "/my-bookings/:path*",
    "/profile/:path*",
    "/favorites/:path*",
    "/booking/:path*",
    "/owner/:path*",
    "/admin/:path*",
  ],
};
