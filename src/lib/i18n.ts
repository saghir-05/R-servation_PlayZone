export const LOCALES = ["fr", "en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_LABELS: Record<Locale, string> = {
  fr: "Français",
  en: "English",
  ar: "العربية",
};

export const LOCALE_COOKIE = "playzone_locale";

type Dictionary = {
  nav: { fields: string; cities: string; how: string; owner: string; login: string; register: string; myBookings: string; favorites: string; profile: string; admin: string; ownerSpace: string; logout: string };
  hero: { eyebrow: string; title: string; subtitle: string; search: string; city: string; sport: string; date: string; allCities: string; allSports: string };
  common: { from: string; perHour: string; book: string; details: string; cancel: string; save: string; loading: string };
};

const dictionaries: Record<Locale, Dictionary> = {
  fr: {
    nav: {
      fields: "Terrains",
      cities: "Villes",
      how: "Comment ça marche",
      owner: "Espace gérant",
      login: "Connexion",
      register: "Créer un compte",
      myBookings: "Mes réservations",
      favorites: "Favoris",
      profile: "Mon profil",
      admin: "Administration",
      ownerSpace: "Espace gérant",
      logout: "Se déconnecter",
    },
    hero: {
      eyebrow: "La réservation sportive, sans friction",
      title: "Trouvez le terrain parfait. Jouez aujourd'hui.",
      subtitle:
        "Football, futsal, padel ou tennis : réservez les meilleurs terrains du Maroc en quelques secondes, au meilleur prix.",
      search: "Rechercher",
      city: "Ville",
      sport: "Sport",
      date: "Date",
      allCities: "Toutes les villes",
      allSports: "Tous les sports",
    },
    common: {
      from: "À partir de",
      perHour: "/ heure",
      book: "Réserver",
      details: "Voir le terrain",
      cancel: "Annuler",
      save: "Enregistrer",
      loading: "Chargement…",
    },
  },
  en: {
    nav: {
      fields: "Fields",
      cities: "Cities",
      how: "How it works",
      owner: "For owners",
      login: "Sign in",
      register: "Create account",
      myBookings: "My bookings",
      favorites: "Favorites",
      profile: "My profile",
      admin: "Admin",
      ownerSpace: "Owner space",
      logout: "Sign out",
    },
    hero: {
      eyebrow: "Sports booking, without the friction",
      title: "Find the perfect pitch. Play today.",
      subtitle:
        "Football, futsal, padel or tennis: book Morocco's best sports fields in seconds, at the best price.",
      search: "Search",
      city: "City",
      sport: "Sport",
      date: "Date",
      allCities: "All cities",
      allSports: "All sports",
    },
    common: {
      from: "From",
      perHour: "/ hour",
      book: "Book",
      details: "View field",
      cancel: "Cancel",
      save: "Save",
      loading: "Loading…",
    },
  },
  ar: {
    nav: {
      fields: "الملاعب",
      cities: "المدن",
      how: "كيف يعمل",
      owner: "مساحة المالك",
      login: "تسجيل الدخول",
      register: "إنشاء حساب",
      myBookings: "حجوزاتي",
      favorites: "المفضلة",
      profile: "ملفي",
      admin: "الإدارة",
      ownerSpace: "مساحة المالك",
      logout: "تسجيل الخروج",
    },
    hero: {
      eyebrow: "حجز رياضي بدون تعقيد",
      title: "اعثر على الملعب المثالي. العب اليوم.",
      subtitle: "كرة القدم، الصالات، البادل أو التنس: احجز أفضل الملاعب في المغرب في ثوانٍ وبأفضل سعر.",
      search: "بحث",
      city: "المدينة",
      sport: "الرياضة",
      date: "التاريخ",
      allCities: "كل المدن",
      allSports: "كل الرياضات",
    },
    common: {
      from: "ابتداءً من",
      perHour: "/ ساعة",
      book: "احجز",
      details: "عرض الملعب",
      cancel: "إلغاء",
      save: "حفظ",
      loading: "جارٍ التحميل…",
    },
  },
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function directionOf(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

export function localeToIntl(locale: Locale): string {
  return locale === "ar" ? "ar-MA" : locale === "en" ? "en-GB" : "fr-MA";
}
