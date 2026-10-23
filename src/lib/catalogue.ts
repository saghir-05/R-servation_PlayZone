import { Prisma, type Field } from "@prisma/client";
import { db } from "@/lib/db";
import { toCents } from "@/lib/money";

export const fieldCardInclude = {
  sport: true,
  images: { orderBy: { sortOrder: "asc" as const }, take: 1 },
  facility: {
    include: { cityRef: { select: { name: true, slug: true } } },
  },
  pricingRules: { where: { isActive: true }, select: { pricePerHour: true, isPeak: true } },
  reviews: { where: { isPublished: true }, select: { rating: true } },
} satisfies Prisma.FieldInclude;

export type FieldCardData = Prisma.FieldGetPayload<{ include: typeof fieldCardInclude }>;

export type FieldSearchFilters = {
  q?: string;
  city?: string;
  sport?: string;
  date?: string;
  time?: string;
  minPrice?: number;
  maxPrice?: number;
  amenities?: string[];
  sort?: string;
  page?: number;
  pageSize?: number;
};

export function fieldRating(field: { reviews: Array<{ rating: number }> }): {
  rating: number | null;
  count: number;
} {
  const count = field.reviews.length;
  if (count === 0) return { rating: null, count: 0 };
  const sum = field.reviews.reduce((total, review) => total + review.rating, 0);
  return { rating: Math.round((sum / count) * 10) / 10, count };
}

export function fieldMinimumPrice(field: {
  pricingRules: Array<{ pricePerHour: Prisma.Decimal | string | number }>;
}): number | null {
  if (field.pricingRules.length === 0) return null;
  return Math.min(...field.pricingRules.map((rule) => toCents(rule.pricePerHour as never)));
}

export function fieldCover(field: {
  images: Array<{ url: string }>;
  facility: { coverImage: string | null };
}): string | null {
  return field.images[0]?.url ?? field.facility.coverImage ?? null;
}

export async function searchFields(filters: FieldSearchFilters = {}) {
  const pageSize = Math.min(Math.max(filters.pageSize ?? 12, 1), 48);
  const page = Math.max(filters.page ?? 1, 1);
  const q = filters.q?.trim();

  const facilityWhere: Prisma.FacilityWhereInput = { status: "PUBLISHED" };
  if (filters.city) facilityWhere.cityRef = { slug: filters.city };
  if (q) {
    facilityWhere.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
      { address: { contains: q, mode: "insensitive" } },
    ];
  }

  const where: Prisma.FieldWhereInput = {
    status: "PUBLISHED",
    facility: facilityWhere,
    ...(filters.sport ? { sport: { slug: filters.sport } } : {}),
  };

  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      {
        facility: {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { city: { contains: q, mode: "insensitive" } },
            { address: { contains: q, mode: "insensitive" } },
          ],
        },
      },
    ];
  }

  const priceFilter: Prisma.DecimalFilter = {};
  if (filters.minPrice !== undefined) priceFilter.gte = filters.minPrice;
  if (filters.maxPrice !== undefined) priceFilter.lte = filters.maxPrice;
  if (Object.keys(priceFilter).length > 0) {
    where.pricingRules = { some: { isActive: true, pricePerHour: priceFilter } };
  }

  if (filters.amenities && filters.amenities.length > 0) {
    where.AND = filters.amenities.map((slug) => ({ facility: { amenities: { some: { slug } } } }));
  }

  const all = await db.field.findMany({
    where,
    include: fieldCardInclude,
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
  });

  const withPrice = all.map((field) => {
    const { rating, count } = fieldRating(field);
    return { field, rating, count, minPrice: fieldMinimumPrice(field) };
  });

  const sorted = withPrice.sort((a, b) => {
    if (filters.sort === "price_asc") return (a.minPrice ?? Infinity) - (b.minPrice ?? Infinity);
    if (filters.sort === "price_desc") return (b.minPrice ?? -Infinity) - (a.minPrice ?? -Infinity);
    if (filters.sort === "rating") return (b.rating ?? 0) - (a.rating ?? 0);
    return Number(b.field.isFeatured) - Number(a.field.isFeatured);
  });

  const total = sorted.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const items = sorted.slice((page - 1) * pageSize, page * pageSize);

  return { items, total, page, pages, pageSize };
}

export async function getFieldBySlug(slug: string) {
  return db.field.findFirst({
    where: { slug, status: "PUBLISHED", facility: { status: "PUBLISHED" } },
    include: {
      sport: true,
      images: { orderBy: { sortOrder: "asc" } },
      pricingRules: { where: { isActive: true }, orderBy: [{ priority: "desc" }, { startMinute: "asc" }] },
      facility: {
        include: {
          cityRef: true,
          amenities: { orderBy: { name: "asc" } },
          openingHours: { orderBy: { dayOfWeek: "asc" } },
          owner: { select: { businessName: true, status: true } },
        },
      },
      reviews: {
        where: { isPublished: true },
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { user: { select: { name: true, image: true } } },
      },
      _count: { select: { favorites: true } },
    },
  });
}

export async function getCitiesWithCounts() {
  const cities = await db.city.findMany({
    orderBy: [{ isPopular: "desc" }, { name: "asc" }],
    include: {
      _count: {
        select: { facilities: { where: { status: "PUBLISHED" } } },
      },
    },
  });
  return cities;
}

export async function getActiveSports() {
  return db.sport.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    include: {
      _count: { select: { fields: { where: { status: "PUBLISHED", facility: { status: "PUBLISHED" } } } } },
    },
  });
}

export async function getFeaturedFields(limit = 6) {
  const { items } = await searchFields({ pageSize: limit });
  return items;
}

export type CatalogueField = Field;
