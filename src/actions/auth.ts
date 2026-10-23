"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { signIn, signOut } from "@/lib/auth";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { loginSchema, registerSchema } from "@/lib/validation/schemas";
import { safeCallbackUrl } from "@/lib/guards";
import { actionErrorMessage, redirectWith } from "@/actions/helpers";
import { isLocale, LOCALE_COOKIE, type Locale } from "@/lib/i18n";

function formObject(formData: FormData) {
  return Object.fromEntries(formData.entries());
}

export async function registerAction(formData: FormData) {
  const raw = formObject(formData);
  const parsed = registerSchema.safeParse({
    ...raw,
    phone: raw.phone || undefined,
    businessName: raw.businessName || undefined,
    acceptTerms: raw.acceptTerms === "on" || raw.acceptTerms === "true",
  });

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Vérifiez les informations saisies.";
    redirectWith("/register", { error: message });
  }

  const data = parsed.data;

  try {
    const existing = await db.user.findUnique({ where: { email: data.email } });
    if (existing) {
      redirectWith("/register", { error: "Un compte existe déjà avec cette adresse e-mail." });
    }

    await db.user.create({
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone || null,
        passwordHash: await hashPassword(data.password),
        role: data.accountType === "owner" ? "OWNER" : "CUSTOMER",
        locale: "fr",
        currency: "MAD",
        ownerProfile:
          data.accountType === "owner"
            ? {
                create: {
                  businessName: data.businessName!,
                  status: "PENDING",
                  phone: data.phone || null,
                  city: null,
                  commissionRate: 5,
                },
              }
            : undefined,
      },
    });
  } catch (error) {
    unstable_rethrow(error);
    redirectWith("/register", { error: actionErrorMessage(error, "Impossible de créer le compte.") });
  }

  redirectWith("/login", {
    success: "Compte créé. Connectez-vous pour continuer.",
    email: data.email,
  });
}

export async function loginAction(formData: FormData) {
  const raw = formObject(formData);
  const callbackUrl = safeCallbackUrl(
    typeof raw.callbackUrl === "string" ? raw.callbackUrl : "/",
    "/",
  );

  const parsed = loginSchema.safeParse({ email: raw.email, password: raw.password });
  if (!parsed.success) {
    redirectWith("/login", {
      error: "Adresse e-mail ou mot de passe invalide.",
      callbackUrl,
    });
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: callbackUrl,
    });
  } catch (error) {
    unstable_rethrow(error);
    redirectWith("/login", {
      error: "Adresse e-mail ou mot de passe incorrect.",
      email: parsed.data.email,
      callbackUrl,
    });
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}

export async function setLocaleAction(formData: FormData) {
  const locale = formData.get("locale");
  const next = formData.get("next");
  if (isLocale(locale)) {
    const store = await cookies();
    store.set(LOCALE_COOKIE, locale satisfies Locale, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  }
  revalidatePath("/");
  const target = typeof next === "string" && next.startsWith("/") ? next : "/";
  redirectWith(target, {});
}
