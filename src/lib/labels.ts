export const SURFACE_LABELS: Record<string, string> = {
  NATURAL_GRASS: "Gazon naturel",
  ARTIFICIAL_GRASS: "Gazon synthétique",
  FUTSAL_COURT: "Futsal",
  PADEL_COURT: "Padel",
  HARD_COURT: "Court dur",
  CLAY: "Terre battue",
  INDOOR: "Indoor",
};

export const ROLE_LABELS_FR: Record<string, string> = {
  CUSTOMER: "Client",
  OWNER: "Gérant",
  STAFF: "Équipe",
  SUPER_ADMIN: "Administrateur",
};

export const DAY_LABELS = [
  "Dimanche",
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
] as const;

export const DAY_SHORT_LABELS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"] as const;

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CARD: "Carte bancaire",
  CASH: "Espèces",
  BANK_TRANSFER: "Virement",
  WALLET: "Portefeuille",
};

export const PAYMENT_PROVIDER_LABELS: Record<string, string> = {
  SIMULATED: "Simulé",
  STRIPE: "Stripe",
  CMI: "CMI",
};

export const EXCEPTION_TYPE_LABELS: Record<string, string> = {
  CLOSURE: "Fermeture",
  MAINTENANCE: "Maintenance",
  BLOCKED_SLOT: "Créneau bloqué",
  SPECIAL_HOURS: "Horaires spéciaux",
};
