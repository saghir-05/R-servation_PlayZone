import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { directionOf } from "@/lib/i18n";
import { getLocale } from "@/lib/locale";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "PlayZone — Réservez votre terrain de sport au Maroc",
    template: "%s · PlayZone",
  },
  description:
    "Réservez les meilleurs terrains de football, futsal, padel et tennis au Maroc. Disponibilités en temps réel, paiement sécurisé, confirmation immédiate.",
  applicationName: "PlayZone",
  keywords: ["terrain de sport", "réservation", "football", "padel", "Maroc", "Casablanca", "Rabat"],
  openGraph: {
    title: "PlayZone — Réservez votre terrain de sport",
    description: "Football, futsal, padel, tennis : trouvez et réservez un terrain en quelques secondes.",
    type: "website",
    locale: "fr_MA",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#0a1628",
  width: "device-width",
  initialScale: 1,
};

/**
 * Attributes that browser extensions inject into the DOM before React hydrates.
 *
 * - `bis_skin_checked` — Bitdefender / Avast / AVG web-shield tag scanned nodes.
 * - `__processed_<uuid>__` — password managers and privacy extensions.
 *
 * They appear after the server HTML has been sent (so they are absent from the
 * server markup) but before hydration (so React sees them on the client), which
 * React reports as a hydration mismatch. Listing them here tells React to
 * ignore those specific attributes instead of patching or warning, while real
 * mismatches — dates, random values, locale formatting — keep being reported.
 */
const EXTENSION_ATTRIBUTES = ["bis_skin_checked", "__processed_012d0712-dde7-4357-bcc3-ffe385a92f1e__"];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const dir = directionOf(locale);

  return (
    <html lang={locale} dir={dir}>
      <head>
        {EXTENSION_ATTRIBUTES.map((attribute) => (
          <meta key={attribute} name="react-dom-ignore-attribute" content={attribute} />
        ))}
      </head>
      {/* The extension attributes land on <body> itself, so it also needs the flag. */}
      <body className="min-h-dvh bg-white text-navy-900 antialiased" suppressHydrationWarning>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-navy-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Aller au contenu principal
        </a>
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
