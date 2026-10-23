import "dotenv/config";
import { createPrismaClient, type AppPrismaClient } from "../src/lib/db-factory";
import { hashPassword } from "../src/lib/password";
import { calculatePrice, type PricingRuleInput } from "../src/lib/booking/pricing";
import { fromCentsString, percentOf, toCents } from "../src/lib/money";
import { localDateKey, shiftDateKey, zonedMinutesToUtc } from "../src/lib/dates";
import {
  formatInstantTime,
  formatDateKey,
} from "../src/lib/dates";

export const DEMO_PASSWORD = "PlayZone123!";

const OWNER1 = "owner-atlas";
const OWNER2 = "owner-anfa";
const OWNER3 = "owner-sahara";

type FieldSeed = {
  id: string;
  name: string;
  sport: string;
  surface:
    | "NATURAL_GRASS"
    | "ARTIFICIAL_GRASS"
    | "FUTSAL_COURT"
    | "PADEL_COURT"
    | "HARD_COURT"
    | "CLAY"
    | "INDOOR";
  capacity: number;
  indoor?: boolean;
  slotMinutes?: number;
  basePrice: number;
  peakPrice: number;
  weekendPrice: number;
  featured?: boolean;
  images: string[];
};

type FacilitySeed = {
  id: string;
  ownerId: string;
  city: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  coverImage: string;
  featured?: boolean;
  amenities: string[];
  opensMinute: number;
  closesMinute: number;
  fields: FieldSeed[];
};

const IMG = {
  footballHero:
    "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1600&q=80",
  football1:
    "https://images.unsplash.com/photo-1551958219-acbc608c6377?auto=format&fit=crop&w=1600&q=80",
  football2:
    "https://images.unsplash.com/photo-1459865264687-595d652de67e?auto=format&fit=crop&w=1600&q=80",
  football3:
    "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1600&q=80",
  futsal1:
    "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?auto=format&fit=crop&w=1600&q=80",
  futsal2:
    "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&w=1600&q=80",
  padel1:
    "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1600&q=80",
  padel2:
    "https://images.unsplash.com/photo-1622163642998-1ea32b0bbc67?auto=format&fit=crop&w=1600&q=80",
  tennis1:
    "https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=1600&q=80",
  tennis2:
    "https://images.unsplash.com/photo-1560012057-4372e14c5085?auto=format&fit=crop&w=1600&q=80",
  basket1:
    "https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1600&q=80",
  basket2:
    "https://images.unsplash.com/photo-1519861531473-9200262188bf?auto=format&fit=crop&w=1600&q=80",
  tennis3:
    "https://images.unsplash.com/photo-1542144582-1ba00456b5e3?auto=format&fit=crop&w=1600&q=80",
  stadium:
    "https://images.unsplash.com/photo-1489944440615-453fc2b6a9a9?auto=format&fit=crop&w=1600&q=80",
  cityFes:
    "https://images.unsplash.com/photo-1572252009286-268acec5ca0a?auto=format&fit=crop&w=1600&q=80",
  cityCasa:
    "https://images.unsplash.com/photo-1597211833712-5e41faa202ea?auto=format&fit=crop&w=1600&q=80",
  cityRabat:
    "https://images.unsplash.com/photo-1569388338678-48b6b60b2e3d?auto=format&fit=crop&w=1600&q=80",
  cityMarrakech:
    "https://images.unsplash.com/photo-1597212618440-806262de4f6b?auto=format&fit=crop&w=1600&q=80",
};

const FACILITIES: FacilitySeed[] = [
  {
    id: "facility-atlas-arena",
    ownerId: OWNER1,
    city: "Fès",
    name: "Atlas Arena",
    slug: "atlas-arena-fes",
    description:
      "Complexe sportif moderne au cœur de Fès : deux terrains synthétiques, futsal indoor et espace détente. Éclairage LED professionnel et vestiaires rénovés.",
    address: "Route de Meknès, Zone Atlas, Fès 30000",
    latitude: 34.0331,
    longitude: -5.0003,
    coverImage: IMG.footballHero,
    featured: true,
    amenities: ["parking", "showers", "lockers", "lighting", "cafeteria", "wifi"],
    opensMinute: 8 * 60,
    closesMinute: 23 * 60,
    fields: [
      {
        id: "field-atlas-football",
        name: "Terrain synthétique A",
        sport: "football",
        surface: "ARTIFICIAL_GRASS",
        capacity: 10,
        basePrice: 200,
        peakPrice: 280,
        weekendPrice: 320,
        featured: true,
        images: [IMG.footballHero, IMG.football1, IMG.football2],
      },
      {
        id: "field-atlas-futsal",
        name: "Futsal indoor",
        sport: "futsal",
        surface: "INDOOR",
        capacity: 10,
        indoor: true,
        basePrice: 180,
        peakPrice: 240,
        weekendPrice: 260,
        images: [IMG.futsal1, IMG.futsal2],
      },
    ],
  },
  {
    id: "facility-al-massira",
    ownerId: OWNER1,
    city: "Casablanca",
    name: "Complexe Al Massira",
    slug: "complexe-al-massira-casablanca",
    description:
      "Le complexe de référence à Casablanca : terrain en gazon naturel, aire de jeu synthétique et deux courts de padel panoramiques.",
    address: "Bd Al Massira, Aïn Chock, Casablanca 20250",
    latitude: 33.537,
    longitude: -7.641,
    coverImage: IMG.stadium,
    featured: true,
    amenities: ["parking", "showers", "lockers", "lighting", "equipment-rental", "cafeteria"],
    opensMinute: 8 * 60,
    closesMinute: 23 * 60,
    fields: [
      {
        id: "field-massira-football",
        name: "Terrain principal",
        sport: "football",
        surface: "NATURAL_GRASS",
        capacity: 22,
        basePrice: 350,
        peakPrice: 450,
        weekendPrice: 500,
        featured: true,
        images: [IMG.stadium, IMG.football3, IMG.football1],
      },
      {
        id: "field-massira-padel",
        name: "Padel 1",
        sport: "padel",
        surface: "PADEL_COURT",
        capacity: 4,
        basePrice: 220,
        peakPrice: 280,
        weekendPrice: 300,
        images: [IMG.padel1, IMG.padel2],
      },
    ],
  },
  {
    id: "facility-padel-anfa",
    ownerId: OWNER2,
    city: "Casablanca",
    name: "Padel Club Anfa",
    slug: "padel-club-anfa-casablanca",
    description:
      "Club de padel premium sur le boulevard d'Anfa. Deux courts panoramiques, location de raquettes, coaching et café lounge.",
    address: "Bd d'Anfa, Casablanca 20000",
    latitude: 33.588,
    longitude: -7.632,
    coverImage: IMG.padel1,
    featured: true,
    amenities: ["parking", "showers", "lockers", "lighting", "equipment-rental", "cafeteria", "wifi"],
    opensMinute: 8 * 60,
    closesMinute: 23 * 60 + 30,
    fields: [
      {
        id: "field-anfa-padel-1",
        name: "Court 1 — Panorama",
        sport: "padel",
        surface: "PADEL_COURT",
        capacity: 4,
        basePrice: 240,
        peakPrice: 320,
        weekendPrice: 340,
        featured: true,
        images: [IMG.padel1, IMG.padel2],
      },
      {
        id: "field-anfa-padel-2",
        name: "Court 2 — Center",
        sport: "padel",
        surface: "PADEL_COURT",
        capacity: 4,
        basePrice: 220,
        peakPrice: 300,
        weekendPrice: 320,
        images: [IMG.padel2, IMG.padel1],
      },
    ],
  },
  {
    id: "facility-rabat-tennis",
    ownerId: OWNER1,
    city: "Rabat",
    name: "Tennis Club Agdal",
    slug: "tennis-club-agdal-rabat",
    description:
      "Terre battue et courts en dur à Agdal. Un cadre calme, des vestiaires soignés et des cours particuliers sur demande.",
    address: "Avenue de France, Agdal, Rabat 10090",
    latitude: 33.997,
    longitude: -6.849,
    coverImage: IMG.tennis1,
    amenities: ["parking", "showers", "lockers", "lighting", "equipment-rental", "cafeteria"],
    opensMinute: 7 * 60,
    closesMinute: 21 * 60,
    fields: [
      {
        id: "field-agdal-tennis-1",
        name: "Court central",
        sport: "tennis",
        surface: "CLAY",
        capacity: 4,
        basePrice: 150,
        peakPrice: 180,
        weekendPrice: 200,
        featured: true,
        images: [IMG.tennis1, IMG.tennis2],
      },
      {
        id: "field-agdal-tennis-2",
        name: "Court 2",
        sport: "tennis",
        surface: "HARD_COURT",
        capacity: 4,
        basePrice: 120,
        peakPrice: 150,
        weekendPrice: 170,
        images: [IMG.tennis2, IMG.tennis3],
      },
    ],
  },
  {
    id: "facility-marrakech-sports",
    ownerId: OWNER2,
    city: "Marrakech",
    name: "Marrakech Sports City",
    slug: "marrakech-sports-city",
    description:
      "Un pôle multisport à Marrakech : football, padel et basket, avec restaurant et espace événementiel pour les tournois.",
    address: "Route de Casablanca, Marrakech 40000",
    latitude: 31.634,
    longitude: -8.056,
    coverImage: IMG.football2,
    featured: true,
    amenities: ["parking", "showers", "lockers", "lighting", "cafeteria", "wifi", "equipment-rental"],
    opensMinute: 8 * 60,
    closesMinute: 23 * 60,
    fields: [
      {
        id: "field-marrakech-football",
        name: "Terrain synthétique",
        sport: "football",
        surface: "ARTIFICIAL_GRASS",
        capacity: 12,
        basePrice: 280,
        peakPrice: 360,
        weekendPrice: 400,
        featured: true,
        images: [IMG.football2, IMG.footballHero],
      },
      {
        id: "field-marrakech-padel",
        name: "Padel Atlas",
        sport: "padel",
        surface: "PADEL_COURT",
        capacity: 4,
        basePrice: 200,
        peakPrice: 260,
        weekendPrice: 280,
        images: [IMG.padel2, IMG.padel1],
      },
      {
        id: "field-marrakech-basket",
        name: "Basket extérieur",
        sport: "basketball",
        surface: "HARD_COURT",
        capacity: 10,
        basePrice: 160,
        peakPrice: 200,
        weekendPrice: 220,
        images: [IMG.basket1, IMG.basket2],
      },
    ],
  },
  {
    id: "facility-futsal-factory",
    ownerId: OWNER1,
    city: "Fès",
    name: "Futsal Factory",
    slug: "futsal-factory-fes",
    description:
      "Le temple du futsal à Fès : terrain indoor climatisé, gradins, sonorisation et location de chaussures.",
    address: "Avenue des FAR, Fès 30000",
    latitude: 34.043,
    longitude: -5.004,
    coverImage: IMG.futsal1,
    amenities: ["parking", "showers", "lockers", "lighting", "air-conditioning", "wifi"],
    opensMinute: 9 * 60,
    closesMinute: 23 * 60,
    fields: [
      {
        id: "field-factory-futsal",
        name: "Terrain indoor",
        sport: "futsal",
        surface: "INDOOR",
        capacity: 10,
        indoor: true,
        basePrice: 170,
        peakPrice: 230,
        weekendPrice: 250,
        images: [IMG.futsal1, IMG.futsal2],
      },
    ],
  },
  {
    id: "facility-gueliz-basket",
    ownerId: OWNER2,
    city: "Marrakech",
    name: "Gueliz Basketball Court",
    slug: "gueliz-basketball-marrakech",
    description:
      "Court de basket outdoor à Guéliz, éclairé jusqu'à 22 h. Idéal pour les matchs entre amis et les entraînements de club.",
    address: "Rue Ibn Aicha, Guéliz, Marrakech 40000",
    latitude: 31.636,
    longitude: -8.012,
    coverImage: IMG.basket1,
    amenities: ["lighting", "showers", "lockers", "equipment-rental"],
    opensMinute: 9 * 60,
    closesMinute: 22 * 60,
    fields: [
      {
        id: "field-gueliz-basket",
        name: "Court principal",
        sport: "basketball",
        surface: "HARD_COURT",
        capacity: 10,
        basePrice: 120,
        peakPrice: 160,
        weekendPrice: 180,
        images: [IMG.basket1, IMG.basket2],
      },
    ],
  },
  {
    id: "facility-rabat-padel",
    ownerId: OWNER2,
    city: "Rabat",
    name: "Padel Agdal Rabat",
    slug: "padel-agdal-rabat",
    description:
      "Court de padel indoor à Agdal, revêtement dernière génération et service de location de raquettes.",
    address: "Avenue Fal Ould Oumeir, Agdal, Rabat 10080",
    latitude: 33.995,
    longitude: -6.847,
    coverImage: IMG.padel2,
    amenities: ["parking", "showers", "lockers", "lighting", "equipment-rental", "cafeteria"],
    opensMinute: 8 * 60,
    closesMinute: 23 * 60,
    fields: [
      {
        id: "field-rabat-padel-1",
        name: "Court indoor",
        sport: "padel",
        surface: "PADEL_COURT",
        capacity: 4,
        indoor: true,
        basePrice: 210,
        peakPrice: 270,
        weekendPrice: 290,
        images: [IMG.padel1, IMG.padel2],
      },
    ],
  },
  {
    id: "facility-casa-tennis",
    ownerId: OWNER2,
    city: "Casablanca",
    name: "Anfa Tennis Club",
    slug: "anfa-tennis-club-casablanca",
    description:
      "Courts en dur face à l'océan, à deux pas de la Corniche. Éclairage pour les sessions en soirée et café clubhouse.",
    address: "Boulevard de la Corniche, Casablanca 20000",
    latitude: 33.594,
    longitude: -7.674,
    coverImage: IMG.tennis2,
    amenities: ["parking", "showers", "lockers", "lighting", "cafeteria"],
    opensMinute: 7 * 60,
    closesMinute: 21 * 60,
    fields: [
      {
        id: "field-casa-tennis-1",
        name: "Court océan",
        sport: "tennis",
        surface: "HARD_COURT",
        capacity: 4,
        basePrice: 130,
        peakPrice: 170,
        weekendPrice: 190,
        images: [IMG.tennis2, IMG.tennis3],
      },
    ],
  },
  {
    id: "facility-stade-rabat",
    ownerId: OWNER1,
    city: "Rabat",
    name: "Stade Municipal Rabat",
    slug: "stade-municipal-rabat",
    description:
      "Terrain de football en gazon naturel au cœur de Rabat, vestiaires collectifs et tribunes pour les matchs de championnat.",
    address: "Avenue Ibn Sina, Rabat 10100",
    latitude: 33.991,
    longitude: -6.837,
    coverImage: IMG.football3,
    amenities: ["parking", "showers", "lockers", "lighting"],
    opensMinute: 8 * 60,
    closesMinute: 22 * 60,
    fields: [
      {
        id: "field-rabat-football",
        name: "Terrain d'honneur",
        sport: "football",
        surface: "NATURAL_GRASS",
        capacity: 22,
        basePrice: 300,
        peakPrice: 400,
        weekendPrice: 450,
        images: [IMG.football3, IMG.stadium],
      },
    ],
  },
];

const CITIES = [
  { name: "Fès", nameAr: "فاس", nameEn: "Fez", slug: "fes", region: "Fès-Meknès", imageUrl: IMG.cityFes, isPopular: true },
  { name: "Casablanca", nameAr: "الدار البيضاء", nameEn: "Casablanca", slug: "casablanca", region: "Casablanca-Settat", imageUrl: IMG.cityCasa, isPopular: true },
  { name: "Rabat", nameAr: "الرباط", nameEn: "Rabat", slug: "rabat", region: "Rabat-Salé-Kénitra", imageUrl: IMG.cityRabat, isPopular: true },
  { name: "Marrakech", nameAr: "مراكش", nameEn: "Marrakesh", slug: "marrakech", region: "Marrakech-Safi", imageUrl: IMG.cityMarrakech, isPopular: true },
];

const SPORTS = [
  { name: "Football", nameAr: "كرة القدم", nameEn: "Football", slug: "football", icon: "⚽", description: "Terrains 5, 7 et 11 joueurs, gazon naturel ou synthétique.", imageUrl: IMG.footballHero },
  { name: "Futsal", nameAr: "كرة الصالات", nameEn: "Futsal", slug: "futsal", icon: "🥅", description: "Terrains indoor pour jouer toute l'année.", imageUrl: IMG.futsal1 },
  { name: "Padel", nameAr: "بادل", nameEn: "Padel", slug: "padel", icon: "🎾", description: "Courts panoramiques et indoor, location de raquettes.", imageUrl: IMG.padel1 },
  { name: "Tennis", nameAr: "التنس", nameEn: "Tennis", slug: "tennis", icon: "🎾", description: "Terre battue et courts en dur, éclairage soirée.", imageUrl: IMG.tennis1 },
  { name: "Basketball", nameAr: "كرة السلة", nameEn: "Basketball", slug: "basketball", icon: "🏀", description: "Courts extérieurs et salles pour matchs et entraînements.", imageUrl: IMG.basket1 },
];

const AMENITIES = [
  { name: "Parking", slug: "parking", icon: "car", category: "services" },
  { name: "Douches", slug: "showers", icon: "shower", category: "services" },
  { name: "Vestiaires", slug: "lockers", icon: "lock", category: "services" },
  { name: "Éclairage", slug: "lighting", icon: "lightbulb", category: "terrain" },
  { name: "Cafétéria", slug: "cafeteria", icon: "coffee", category: "services" },
  { name: "Wi-Fi", slug: "wifi", icon: "wifi", category: "services" },
  { name: "Location de matériel", slug: "equipment-rental", icon: "dumbbell", category: "terrain" },
  { name: "Climatisation", slug: "air-conditioning", icon: "wind", category: "terrain" },
  { name: "Accès PMR", slug: "accessibility", icon: "accessibility", category: "services" },
];

function rulesFor(field: FieldSeed): PricingRuleInput[] {
  return [
    {
      id: `${field.id}-base`,
      label: "Tarif heures creuses",
      dayOfWeek: null,
      startMinute: 0,
      endMinute: 1440,
      pricePerHourCents: field.basePrice * 100,
      priority: 0,
      isPeak: false,
    },
    {
      id: `${field.id}-peak`,
      label: "Heures de pointe",
      dayOfWeek: null,
      startMinute: 17 * 60,
      endMinute: 23 * 60 + 59,
      pricePerHourCents: field.peakPrice * 100,
      priority: 10,
      isPeak: true,
    },
    {
      id: `${field.id}-weekend`,
      label: "Week-end",
      dayOfWeek: 6,
      startMinute: 0,
      endMinute: 1440,
      pricePerHourCents: field.weekendPrice * 100,
      priority: 20,
      isPeak: true,
    },
    {
      id: `${field.id}-weekend-sunday`,
      label: "Week-end",
      dayOfWeek: 0,
      startMinute: 0,
      endMinute: 1440,
      pricePerHourCents: field.weekendPrice * 100,
      priority: 20,
      isPeak: true,
    },
  ];
}

async function seedUsers(client: AppPrismaClient) {
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const users = [
    { email: "admin@playzone.ma", name: "Amina El Fassi", role: "SUPER_ADMIN" as const, phone: "+212 600 000 001" },
    { email: "owner@playzone.ma", name: "Karim Benjelloun", role: "OWNER" as const, phone: "+212 600 000 002" },
    { email: "owner2@playzone.ma", name: "Leila Mansouri", role: "OWNER" as const, phone: "+212 600 000 003" },
    { email: "owner3@playzone.ma", name: "Hamza Ouazzani", role: "OWNER" as const, phone: "+212 600 000 004" },
    { email: "staff@playzone.ma", name: "Nadia Alaoui", role: "STAFF" as const, phone: "+212 600 000 005" },
    { email: "client@playzone.ma", name: "Yassine El Amrani", role: "CUSTOMER" as const, phone: "+212 611 111 111" },
    { email: "client2@playzone.ma", name: "Salma Bennani", role: "CUSTOMER" as const, phone: "+212 622 222 222" },
    { email: "client3@playzone.ma", name: "Omar Tazi", role: "CUSTOMER" as const, phone: "+212 633 333 333" },
  ];

  const byEmail: Record<string, { id: string }> = {};
  for (const user of users) {
    const row = await client.user.upsert({
      where: { email: user.email },
      update: {
        name: user.name,
        role: user.role,
        phone: user.phone,
        passwordHash,
        isActive: true,
      },
      create: {
        email: user.email,
        name: user.name,
        role: user.role,
        phone: user.phone,
        passwordHash,
        locale: "fr",
        currency: "MAD",
      },
      select: { id: true },
    });
    byEmail[user.email] = row;
  }

  const owners = [
    {
      id: OWNER1,
      userId: byEmail["owner@playzone.ma"].id,
      businessName: "Atlas Sports Group",
      legalName: "Atlas Sports SARL",
      status: "VERIFIED" as const,
      city: "Fès",
      commissionRate: "5.00",
      verifiedAt: new Date(),
    },
    {
      id: OWNER2,
      userId: byEmail["owner2@playzone.ma"].id,
      businessName: "Anfa Padel & Sports",
      legalName: "Anfa Sports SARL",
      status: "VERIFIED" as const,
      city: "Casablanca",
      commissionRate: "6.00",
      verifiedAt: new Date(),
    },
    {
      id: OWNER3,
      userId: byEmail["owner3@playzone.ma"].id,
      businessName: "Sahara Courts",
      legalName: "Sahara Courts SARL",
      status: "PENDING" as const,
      city: "Agadir",
      commissionRate: "5.00",
      verifiedAt: null,
    },
  ];

  for (const owner of owners) {
    await client.ownerProfile.upsert({
      where: { id: owner.id },
      update: owner,
      create: {
        ...owner,
        phone: "+212 600 000 010",
        address: "Adresse de démonstration",
        description: "Profil de démonstration PlayZone.",
      },
    });
  }

  await client.staffMember.upsert({
    where: { userId_ownerId: { userId: byEmail["staff@playzone.ma"].id, ownerId: OWNER1 } },
    update: { isActive: true, title: "Responsable réservations" },
    create: {
      userId: byEmail["staff@playzone.ma"].id,
      ownerId: OWNER1,
      title: "Responsable réservations",
    },
  });

  return byEmail;
}

async function seedCatalogue(client: AppPrismaClient) {
  for (const city of CITIES) {
    await client.city.upsert({
      where: { slug: city.slug },
      update: city,
      create: city,
    });
  }

  for (const sport of SPORTS) {
    await client.sport.upsert({
      where: { slug: sport.slug },
      update: sport,
      create: sport,
    });
  }

  for (const amenity of AMENITIES) {
    await client.amenity.upsert({
      where: { slug: amenity.slug },
      update: amenity,
      create: amenity,
    });
  }

  const sports = await client.sport.findMany({ select: { id: true, slug: true } });
  const sportBySlug = Object.fromEntries(sports.map((sport) => [sport.slug, sport.id]));
  const amenityRows = await client.amenity.findMany({ select: { id: true, slug: true } });
  const amenityBySlug = Object.fromEntries(amenityRows.map((a) => [a.slug, a.id]));

  for (const facility of FACILITIES) {
    const cityRow = await client.city.findUniqueOrThrow({ where: { slug: CITIES.find((c) => c.name === facility.city)!.slug } });

    const created = await client.facility.upsert({
      where: { id: facility.id },
      update: {
        ownerId: facility.ownerId,
        cityId: cityRow.id,
        name: facility.name,
        slug: facility.slug,
        description: facility.description,
        address: facility.address,
        city: facility.city,
        latitude: facility.latitude,
        longitude: facility.longitude,
        coverImage: facility.coverImage,
        status: "PUBLISHED",
        isDemo: true,
        isFeatured: facility.featured ?? false,
        amenities: { set: facility.amenities.map((slug) => ({ id: amenityBySlug[slug] })).filter((a) => a.id) },
        rules:
          "Arrivez 10 minutes avant votre créneau. Chaussures de sport obligatoires. Annulation gratuite jusqu'à 24 h avant le match. Les établissements affichés sont des données de démonstration.",
      },
      create: {
        id: facility.id,
        ownerId: facility.ownerId,
        cityId: cityRow.id,
        name: facility.name,
        slug: facility.slug,
        description: facility.description,
        address: facility.address,
        city: facility.city,
        latitude: facility.latitude,
        longitude: facility.longitude,
        coverImage: facility.coverImage,
        status: "PUBLISHED",
        isDemo: true,
        isFeatured: facility.featured ?? false,
        timezone: "Africa/Casablanca",
        currency: "MAD",
        cancellationHours: 24,
        minAdvanceMinutes: 60,
        maxAdvanceDays: 60,
        depositPercent: 0,
        allowPayAtVenue: true,
        amenities: { connect: facility.amenities.map((slug) => ({ id: amenityBySlug[slug] })).filter((a) => a.id) },
        rules:
          "Arrivez 10 minutes avant votre créneau. Chaussures de sport obligatoires. Annulation gratuite jusqu'à 24 h avant le match. Les établissements affichés sont des données de démonstration.",
      },
    });

    // Padel Anfa requires a 30 % deposit online, to demonstrate deposit flows.
    if (facility.id === "facility-padel-anfa") {
      await client.facility.update({
        where: { id: created.id },
        data: { depositPercent: 30, requireDepositOnline: true },
      });
    }

    for (let day = 0; day <= 6; day += 1) {
      await client.openingHours.upsert({
        where: { facilityId_dayOfWeek: { facilityId: created.id, dayOfWeek: day } },
        update: { opensMinute: facility.opensMinute, closesMinute: facility.closesMinute, isClosed: false },
        create: {
          facilityId: created.id,
          dayOfWeek: day,
          opensMinute: facility.opensMinute,
          closesMinute: facility.closesMinute,
        },
      });
    }

    for (const field of facility.fields) {
      await client.field.upsert({
        where: { id: field.id },
        update: {
          facilityId: created.id,
          sportId: sportBySlug[field.sport],
          name: field.name,
          slug: field.id.replace("field-", ""),
          status: "PUBLISHED",
          surface: field.surface,
          capacity: field.capacity,
          indoor: field.indoor ?? false,
          slotMinutes: field.slotMinutes ?? 60,
          minDurationMinutes: 60,
          maxDurationMinutes: 180,
          isFeatured: field.featured ?? false,
        },
        create: {
          id: field.id,
          facilityId: created.id,
          sportId: sportBySlug[field.sport],
          name: field.name,
          slug: field.id.replace("field-", ""),
          description: `${field.name} — ${facility.name}. Donnée de démonstration.`,
          status: "PUBLISHED",
          surface: field.surface,
          capacity: field.capacity,
          indoor: field.indoor ?? false,
          slotMinutes: field.slotMinutes ?? 60,
          minDurationMinutes: 60,
          maxDurationMinutes: 180,
          isFeatured: field.featured ?? false,
        },
      });

      await client.pricingRule.deleteMany({ where: { fieldId: field.id } });
      const rules = rulesFor(field);
      await client.pricingRule.createMany({
        data: rules.map((rule) => ({
          id: rule.id,
          fieldId: field.id,
          label: rule.label,
          dayOfWeek: rule.dayOfWeek,
          startMinute: rule.startMinute,
          endMinute: Math.min(1440, rule.endMinute),
          pricePerHour: fromCentsString(rule.pricePerHourCents),
          currency: "MAD",
          priority: rule.priority,
          isPeak: rule.isPeak,
          isActive: true,
        })),
      });

      await client.fieldImage.deleteMany({ where: { fieldId: field.id } });
      await client.fieldImage.createMany({
        data: field.images.map((url, index) => ({
          fieldId: field.id,
          url,
          alt: `${field.name} — ${facility.name}`,
          sortOrder: index,
          isCover: index === 0,
        })),
      });
    }

    await client.availabilityException.deleteMany({ where: { facilityId: created.id } });
  }

  // Demo maintenance windows relative to the current date.
  const today = localDateKey(new Date(), "Africa/Casablanca");
  const padelDate = shiftDateKey(today, 1);
  await client.availabilityException.create({
    data: {
      facilityId: "facility-padel-anfa",
      fieldId: "field-anfa-padel-1",
      type: "MAINTENANCE",
      startsAt: zonedMinutesToUtc(padelDate, 14 * 60, "Africa/Casablanca"),
      endsAt: zonedMinutesToUtc(padelDate, 16 * 60, "Africa/Casablanca"),
      startMinute: 14 * 60,
      endMinute: 16 * 60,
      reason: "Maintenance du court panoramique (démonstration).",
    },
  });

  const footballDate = shiftDateKey(today, 2);
  await client.availabilityException.create({
    data: {
      facilityId: "facility-marrakech-sports",
      fieldId: "field-marrakech-football",
      type: "CLOSURE",
      startsAt: zonedMinutesToUtc(footballDate, 0, "Africa/Casablanca"),
      endsAt: zonedMinutesToUtc(shiftDateKey(footballDate, 1), 0, "Africa/Casablanca"),
      reason: "Fermeture exceptionnelle (démonstration).",
    },
  });
}

async function seedCoupons(client: AppPrismaClient) {
  await client.couponRedemption.deleteMany({
    where: { coupon: { code: { in: ["WELCOME10", "PADEL50", "WEEKEND15"] } } },
  });

  await client.coupon.upsert({
    where: { code: "WELCOME10" },
    update: {
      isActive: true,
      type: "PERCENT",
      value: "10",
      minAmount: "100",
      maxDiscount: "80",
      maxRedemptions: 1000,
      perCustomerLimit: 1,
      redemptionCount: 0,
      startsAt: null,
      endsAt: null,
      description: "−10 % sur votre première réservation (démo).",
    },
    create: {
      code: "WELCOME10",
      type: "PERCENT",
      value: "10",
      currency: "MAD",
      minAmount: "100",
      maxDiscount: "80",
      maxRedemptions: 1000,
      perCustomerLimit: 1,
      isActive: true,
      description: "−10 % sur votre première réservation (démo).",
    },
  });

  await client.coupon.upsert({
    where: { code: "PADEL50" },
    update: {
      isActive: true,
      type: "FIXED",
      value: "50",
      minAmount: "200",
      maxDiscount: "50",
      maxRedemptions: 200,
      perCustomerLimit: 1,
      redemptionCount: 0,
      startsAt: null,
      endsAt: null,
      description: "50 MAD offerts dès 200 MAD de padel (démo).",
    },
    create: {
      code: "PADEL50",
      type: "FIXED",
      value: "50",
      currency: "MAD",
      minAmount: "200",
      maxDiscount: "50",
      maxRedemptions: 200,
      perCustomerLimit: 1,
      isActive: true,
      description: "50 MAD offerts dès 200 MAD de padel (démo).",
    },
  });

  await client.coupon.upsert({
    where: { code: "WEEKEND15" },
    update: {
      isActive: true,
      type: "PERCENT",
      value: "15",
      minAmount: "150",
      maxDiscount: "100",
      maxRedemptions: 500,
      perCustomerLimit: 2,
      redemptionCount: 0,
      startsAt: null,
      endsAt: null,
      description: "−15 % le week-end (démo).",
    },
    create: {
      code: "WEEKEND15",
      type: "PERCENT",
      value: "15",
      currency: "MAD",
      minAmount: "150",
      maxDiscount: "100",
      maxRedemptions: 500,
      perCustomerLimit: 2,
      isActive: true,
      description: "−15 % le week-end (démo).",
    },
  });
}

type DemoBooking = {
  id: string;
  reference: string;
  fieldId: string;
  customerEmail: string;
  dayOffset: number;
  startMinute: number;
  durationMinutes: number;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
  paidFraction?: number;
  method?: "CARD" | "CASH" | "BANK_TRANSFER";
  couponCode?: string;
  review?: { rating: number; comment: string };
};

async function seedBookings(client: AppPrismaClient, users: Record<string, { id: string }>) {
  await client.booking.deleteMany({ where: { reference: { startsWith: "PZ-DEMO" } } });
  await client.notification.deleteMany({
    where: {
      userId: { in: Object.values(users).map((u) => u.id) },
      title: {
        in: [
          "Réservation confirmée",
          "Créneau réservé temporairement",
          "Réservation annulée",
          "Paiement confirmé",
          "Réservation enregistrée",
        ],
      },
    },
  });

  const fields = await client.field.findMany({
    where: { id: { in: ["field-atlas-football", "field-atlas-futsal", "field-anfa-padel-1", "field-anfa-padel-2", "field-marrakech-football", "field-agdal-tennis-1", "field-factory-futsal", "field-rabat-football"] } },
    include: {
      pricingRules: true,
      facility: true,
      images: { orderBy: { sortOrder: "asc" }, take: 1 },
    },
  });
  const fieldById = Object.fromEntries(fields.map((field) => [field.id, field]));

  const demos: DemoBooking[] = [
    {
      id: "demo-booking-1",
      reference: "PZ-DEMO0001",
      fieldId: "field-atlas-football",
      customerEmail: "client@playzone.ma",
      dayOffset: 1,
      startMinute: 18 * 60,
      durationMinutes: 90,
      status: "CONFIRMED",
      paidFraction: 1,
      method: "CARD",
    },
    {
      id: "demo-booking-2",
      reference: "PZ-DEMO0002",
      fieldId: "field-atlas-futsal",
      customerEmail: "client2@playzone.ma",
      dayOffset: 0,
      startMinute: 20 * 60,
      durationMinutes: 60,
      status: "CONFIRMED",
      paidFraction: 1,
      method: "CARD",
    },
    {
      id: "demo-booking-3",
      reference: "PZ-DEMO0003",
      fieldId: "field-anfa-padel-1",
      customerEmail: "client@playzone.ma",
      dayOffset: 2,
      startMinute: 19 * 60,
      durationMinutes: 90,
      status: "CONFIRMED",
      paidFraction: 0.3,
      method: "CARD",
      couponCode: "PADEL50",
    },
    {
      id: "demo-booking-4",
      reference: "PZ-DEMO0004",
      fieldId: "field-marrakech-football",
      customerEmail: "client2@playzone.ma",
      dayOffset: -2,
      startMinute: 18 * 60,
      durationMinutes: 60,
      status: "COMPLETED",
      paidFraction: 1,
      method: "CARD",
      review: { rating: 5, comment: "Terrain impeccable et accueil très professionnel. On reviendra !" },
    },
    {
      id: "demo-booking-5",
      reference: "PZ-DEMO0005",
      fieldId: "field-agdal-tennis-1",
      customerEmail: "client@playzone.ma",
      dayOffset: -5,
      startMinute: 10 * 60,
      durationMinutes: 90,
      status: "COMPLETED",
      paidFraction: 1,
      method: "CARD",
      review: { rating: 4, comment: "Très bon court, un peu d'attente à l'accueil." },
    },
    {
      id: "demo-booking-6",
      reference: "PZ-DEMO0006",
      fieldId: "field-factory-futsal",
      customerEmail: "client2@playzone.ma",
      dayOffset: 3,
      startMinute: 20 * 60,
      durationMinutes: 60,
      status: "CANCELLED",
      paidFraction: 1,
      method: "CARD",
    },
    {
      id: "demo-booking-7",
      reference: "PZ-DEMO0007",
      fieldId: "field-anfa-padel-2",
      customerEmail: "client3@playzone.ma",
      dayOffset: 4,
      startMinute: 17 * 60,
      durationMinutes: 60,
      status: "CONFIRMED",
      paidFraction: 0,
      method: "CASH",
    },
  ];

  let welcomeCouponUsed = false;

  for (const demo of demos) {
    const field = fieldById[demo.fieldId];
    if (!field) continue;

    const customer = await client.user.findUniqueOrThrow({ where: { email: demo.customerEmail } });
    const timezone = field.facility.timezone;
    const dateKey = shiftDateKey(localDateKey(new Date(), timezone), demo.dayOffset);
    const startsAt = zonedMinutesToUtc(dateKey, demo.startMinute, timezone);
    const endsAt = new Date(startsAt.getTime() + demo.durationMinutes * 60_000);

    const pricingRules: PricingRuleInput[] = field.pricingRules.map((rule) => ({
      id: rule.id,
      label: rule.label,
      dayOfWeek: rule.dayOfWeek,
      startMinute: rule.startMinute,
      endMinute: rule.endMinute,
      pricePerHourCents: toCents(rule.pricePerHour),
      priority: rule.priority,
      isPeak: rule.isPeak,
      validFrom: rule.validFrom,
      validTo: rule.validTo,
      isActive: rule.isActive,
    }));

    const price = calculatePrice({
      rules: pricingRules,
      dateKey,
      startMinute: demo.startMinute,
      durationMinutes: demo.durationMinutes,
      currency: field.facility.currency,
    });

    let discountCents = 0;
    let couponId: string | null = null;
    if (demo.couponCode && !welcomeCouponUsed) {
      const coupon = await client.coupon.findUnique({ where: { code: demo.couponCode } });
      if (coupon && coupon.isActive) {
        discountCents = Math.min(
          price.subtotalCents,
          Math.round(price.subtotalCents * (Number(coupon.value) / 100)),
          coupon.maxDiscount ? toCents(coupon.maxDiscount) : Number.MAX_SAFE_INTEGER,
        );
        couponId = coupon.id;
        welcomeCouponUsed = true;
      }
    }

    const totalCents = Math.max(0, price.subtotalCents - discountCents);
    const paidCents = Math.round(totalCents * (demo.paidFraction ?? 0));
    const now = new Date();
    const isCancelled = demo.status === "CANCELLED";

    const booking = await client.booking.create({
      data: {
        id: demo.id,
        reference: demo.reference,
        fieldId: demo.fieldId,
        customerId: customer.id,
        status: demo.status,
        source: "ONLINE",
        startsAt,
        endsAt,
        durationMinutes: demo.durationMinutes,
        slotMinutes: field.slotMinutes,
        currency: field.facility.currency,
        subtotal: fromCentsString(price.subtotalCents),
        discount: fromCentsString(discountCents),
        total: fromCentsString(totalCents),
        amountPaid: fromCentsString(isCancelled ? 0 : paidCents),
        amountDue: fromCentsString(isCancelled ? 0 : totalCents - paidCents),
        customerName: customer.name,
        customerEmail: customer.email,
        customerPhone: customer.phone ?? "+212 600 000 000",
        notes: "Réservation de démonstration PlayZone.",
        confirmedAt: demo.status === "PENDING" ? null : now,
        couponId,
        completedAt: demo.status === "COMPLETED" ? endsAt : null,
        cancelledAt: isCancelled ? now : null,
        cancellationReason: isCancelled ? "Annulation du client (démonstration)" : null,
        priceBreakdown: {
          subtotalCents: price.subtotalCents,
          discountCents,
          totalCents,
          currency: field.facility.currency,
          lines: price.lines,
          demo: true,
        },
      },
    });

    if (couponId) {
      await client.couponRedemption.create({
        data: { couponId, userId: customer.id, bookingId: booking.id },
      });
      await client.coupon.update({ where: { id: couponId }, data: { redemptionCount: { increment: 1 } } });
    }

    if (isCancelled) {
      const payment = await client.payment.create({
        data: {
          bookingId: booking.id,
          provider: "SIMULATED",
          method: "CARD",
          status: "REFUNDED",
          amount: fromCentsString(totalCents),
          amountRefunded: fromCentsString(totalCents),
          currency: field.facility.currency,
          providerRef: `sim_${demo.reference}`,
          paidAt: now,
          metadata: { simulated: true, demo: true, note: "Paiement simulé — démonstration." },
        },
      });
      await client.refund.create({
        data: {
          paymentId: payment.id,
          bookingId: booking.id,
          amount: fromCentsString(totalCents),
          currency: field.facility.currency,
          status: "PROCESSED",
          reason: "Annulation de démonstration",
          providerRef: `simrefund_${demo.reference}`,
          processedAt: now,
        },
      });
    } else if (paidCents > 0) {
      await client.payment.create({
        data: {
          bookingId: booking.id,
          provider: "SIMULATED",
          method: demo.method ?? "CARD",
          status: "PAID",
          amount: fromCentsString(paidCents),
          currency: field.facility.currency,
          providerRef: `sim_${demo.reference}`,
          paidAt: now,
          metadata: {
            simulated: true,
            demo: true,
            note: "Paiement simulé — aucun débit réel. Données de démonstration.",
            deposit: paidCents < totalCents,
          },
        },
      });

      await client.commission.create({
        data: {
          bookingId: booking.id,
          ownerId: field.facility.ownerId,
          amount: fromCentsString(percentOf(totalCents, Number(field.facility.ownerId === OWNER2 ? 6 : 5))),
          currency: field.facility.currency,
          rate: field.facility.ownerId === OWNER2 ? "6.00" : "5.00",
          status: "PENDING",
        },
      });
    } else {
      await client.payment.create({
        data: {
          bookingId: booking.id,
          provider: "SIMULATED",
          method: demo.method ?? "CASH",
          status: "PENDING",
          amount: fromCentsString(totalCents),
          currency: field.facility.currency,
          metadata: {
            simulated: true,
            demo: true,
            note: "Paiement sur place — démonstration.",
          },
        },
      });
    }

    await client.notification.create({
      data: {
        userId: customer.id,
        bookingId: booking.id,
        channel: "IN_APP",
        status: "SENT",
        title: isCancelled ? "Réservation annulée" : demo.status === "CONFIRMED" ? "Réservation confirmée" : demo.status === "COMPLETED" ? "Réservation terminée" : "Réservation en attente",
        body: `${field.name} · ${formatDateKey(dateKey, "fr")} à ${formatInstantTime(startsAt, timezone)} · ${demo.reference}`,
        readAt: demo.status === "COMPLETED" ? now : null,
        sentAt: now,
      },
    });

    if (demo.review) {
      await client.review.create({
        data: {
          bookingId: booking.id,
          fieldId: demo.fieldId,
          userId: customer.id,
          rating: demo.review.rating,
          comment: demo.review.comment,
          isPublished: true,
        },
      });
    }
  }

  const favorites = [
    { userId: users["client@playzone.ma"].id, fieldId: "field-atlas-football" },
    { userId: users["client@playzone.ma"].id, fieldId: "field-anfa-padel-1" },
    { userId: users["client2@playzone.ma"].id, fieldId: "field-marrakech-football" },
  ];

  for (const favorite of favorites) {
    await client.favorite.upsert({
      where: { userId_fieldId: favorite },
      update: {},
      create: favorite,
    });
  }
}

async function seedOperations(client: AppPrismaClient, users: Record<string, { id: string }>) {
  const settings: Record<string, string> = {
    "platform.commission_rate": "5",
    "platform.currency": "MAD",
    "platform.name": "PlayZone",
    "platform.support_email": "contact@playzone.ma",
    "platform.demo_mode": "true",
    "booking.hold_minutes": "15",
    "booking.max_advance_days": "60",
  };

  for (const [key, value] of Object.entries(settings)) {
    await client.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
  }

  await client.auditLog.deleteMany({
    where: { action: { startsWith: "DEMO_" } },
  });

  const demoLogs = [
    { action: "DEMO_SEED", entityType: "Platform", actorEmail: "admin@playzone.ma", metadata: { note: "Jeu de données de démonstration initialisé." } },
    { action: "DEMO_OWNER_VERIFIED", entityType: "OwnerProfile", entityId: OWNER1, actorEmail: "admin@playzone.ma", metadata: { businessName: "Atlas Sports Group" } },
    { action: "DEMO_OWNER_PENDING", entityType: "OwnerProfile", entityId: OWNER3, actorEmail: "owner3@playzone.ma", metadata: { businessName: "Sahara Courts" } },
    { action: "DEMO_BOOKING_CONFIRMED", entityType: "Booking", entityId: "demo-booking-1", actorEmail: "client@playzone.ma", metadata: { reference: "PZ-DEMO0001" } },
  ];

  for (const log of demoLogs) {
    await client.auditLog.create({
      data: {
        actorId: users[log.actorEmail]?.id ?? null,
        actorEmail: log.actorEmail,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId ?? null,
        metadata: log.metadata,
      },
    });
  }
}

export async function seed(client: AppPrismaClient) {
  console.log("→ Seeding PlayZone demonstration data…");
  const users = await seedUsers(client);
  await seedCatalogue(client);
  await seedCoupons(client);
  await seedBookings(client, users);
  await seedOperations(client, users);

  const counts = {
    facilities: await client.facility.count({ where: { isDemo: true } }),
    fields: await client.field.count(),
    bookings: await client.booking.count({ where: { reference: { startsWith: "PZ-DEMO" } } }),
    users: await client.user.count(),
  };

  console.log(
    `✓ Demo data ready — ${counts.facilities} facilities, ${counts.fields} fields, ${counts.bookings} bookings, ${counts.users} users.`,
  );
  console.log("  Demo password for every seeded account: " + DEMO_PASSWORD);
  console.log("  These facilities are fictional demonstration inventory.");
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("prisma/seed.ts");

if (isDirectRun) {
  const client = createPrismaClient();
  seed(client)
    .then(async () => {
      if (process.env.PGLITE_DATA_DIR) {
        // The adapter keeps a worker alive; allow the process to exit cleanly.
        process.exit(0);
      }
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
