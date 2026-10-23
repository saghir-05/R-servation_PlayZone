import { redirect } from "next/navigation";

export function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export function redirectWith(
  path: string,
  params: Record<string, string | number | undefined | null>,
): never {
  redirect(`${path}${buildQuery(params)}`);
}

/** User-facing error message for a failed server action. */
export function actionErrorMessage(error: unknown, fallback = "Une erreur est survenue."): string {
  if (error instanceof Error && error.message) {
    if (process.env.NODE_ENV === "production" && /prisma|sql|constraint|stack/i.test(error.message)) {
      return fallback;
    }
    return error.message;
  }
  return fallback;
}
