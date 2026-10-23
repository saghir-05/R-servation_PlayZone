"use client";

import { usePathname } from "next/navigation";
import { Globe2 } from "lucide-react";
import { setLocaleAction } from "@/actions/auth";
import { LOCALE_LABELS, LOCALES, type Locale } from "@/lib/i18n";

export function LocaleSwitcher({ locale, tone = "dark" }: { locale: Locale; tone?: "dark" | "light" }) {
  const pathname = usePathname();

  return (
    <form action={setLocaleAction} className="relative inline-flex items-center">
      <Globe2
        className={`pointer-events-none absolute start-2.5 size-4 ${tone === "light" ? "text-white/60" : "text-navy-400"}`}
        aria-hidden
      />
      <input type="hidden" name="next" value={pathname || "/"} />
      <label className="sr-only" htmlFor="locale-select">
        Langue
      </label>
      <select
        id="locale-select"
        name="locale"
        defaultValue={locale}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className={`h-9 cursor-pointer appearance-none rounded-full border py-0 ps-8 pe-3 text-xs font-semibold outline-none transition ${
          tone === "light"
            ? "border-white/15 bg-white/10 text-white hover:bg-white/15"
            : "border-navy-200 bg-white text-navy-700 hover:border-navy-300"
        }`}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code} className="text-navy-900">
            {LOCALE_LABELS[code]}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="ms-1 text-xs underline">
          OK
        </button>
      </noscript>
    </form>
  );
}
