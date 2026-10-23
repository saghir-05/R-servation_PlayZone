import { cookies } from "next/headers";
import { isLocale, LOCALE_COOKIE, type Locale } from "@/lib/i18n";

/** Reads the locale cookie on the server. Kept separate from i18n.ts so that
 * client components can import dictionaries without pulling in next/headers. */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : "fr";
}
