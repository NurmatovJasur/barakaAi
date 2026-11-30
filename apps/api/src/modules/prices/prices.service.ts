import { Prisma } from '@prisma/client';
import { z } from 'zod';
import {
  CATEGORY_SLUGS,
  PRODUCT_NAMES_RU,
  paginationSchema,
  type CategorySlug,
  type DecimalString,
  type OfferDto,
  type VerificationStatus,
} from '@smp/shared';
import { prisma } from '../../config/prisma';
import { offerInclude, usableOfferSql, type OfferWithRelations } from '../../repositories/offer.repository';
import { toOfferDto } from '../../services/supplierOffer.service';
import { D, money, qty } from '../../utils/decimal';

export const priceBoardQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  category: z.enum(CATEGORY_SLUGS).optional(),
  supplierId: z.string().uuid().optional(),
  inStock: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  maxMoq: z.coerce.number().positive().max(1_000_000).optional(),
  sort: z.enum(['price_asc', 'price_desc', 'updated', 'name']).default('updated'),
});
export type PriceBoardQuery = z.infer<typeof priceBoardQuerySchema>;

export interface PriceBoardRowDto extends OfferDto {
  productImageUrl: string | null;
  categorySlug: CategorySlug;
  categoryName: string;
  /** Cheapest usable offer price for this product (same unit, UZS), null if none */
  productMinPrice: DecimalString | null;
  /** This offer is (one of) the cheapest usable offers for its product */
  isCheapest: boolean;
}

export interface PriceBoardDto {
  items: PriceBoardRowDto[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  /** Most recent lastUpdated among matched offers */
  lastUpdated: string | null;
  /** True when any matched offer is demo data */
  isDemo: boolean;
}

export interface SupplierCompareRowDto {
  id: string;
  companyName: string;
  district: string;
  deliveryZones: string[];
  rating: DecimalString | null;
  reviewCount: number;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  /** Usable offers only */
  offerCount: number;
  /** Distinct category names over usable offers */
  categories: string[];
  /** Min / max minimum-order quantity over usable offers (units may differ between products) */
  minOrderMin: DecimalString | null;
  minOrderMax: DecimalString | null;
  /** Max delivery cost over usable offers */
  deliveryCost: DecimalString | null;
  /** Max estimated delivery days over usable offers */
  deliveryDays: number | null;
  /** Not stored anywhere — always null, UI shows "нет данных" */
  paymentTerms: null;
  /** Number of products for which this supplier has the cheapest usable offer (ties count for each) */
  cheapestCount: number;
}

const boardInclude = {
  ...offerInclude,
  product: {
    select: {
      id: true,
      name: true,
      isActive: true,
      unit: true,
      imageUrl: true,
      category: { select: { slug: true, name: true } },
    },
  },
} satisfies Prisma.SupplierOfferInclude;

type BoardOffer = Prisma.SupplierOfferGetPayload<{ include: typeof boardInclude }>;

/** JS twin of usableOfferSql plus the "same unit as product, UZS" rule used for price comparison. */
function isComparableUsable(
  o: Pick<BoardOffer, 'availabilityStatus' | 'dataQualityStatus' | 'expiresAt' | 'unit' | 'currency'> & {
    supplier: { isActive: boolean };
    product: { unit: string };
  },
  now: Date,
): boolean {
  return (
    o.availabilityStatus !== 'OUT_OF_STOCK' &&
    (o.dataQualityStatus === 'VALID' || o.dataQualityStatus === 'WARNING') &&
    (o.expiresAt === null || o.expiresAt > now) &&
    o.supplier.isActive &&
    o.unit === o.product.unit &&
    o.currency === 'UZS'
  );
}

/** Cheapest usable price per product (same unit as product, UZS) — one query for all products. */
async function minPriceByProduct(): Promise<Map<string, string>> {
  const rows = await prisma.$queryRaw<{ productId: string; minPrice: string }[]>`
    SELECT o."productId", MIN(o.price)::text AS "minPrice"
    FROM "SupplierOffer" o
    JOIN "Product" p ON p.id = o."productId"
    WHERE o.unit = p.unit AND o.currency = 'UZS' AND ${usableOfferSql}
    GROUP BY o."productId"`;
  return new Map(rows.map((r) => [r.productId, r.minPrice]));
}

function searchWhere(search: string): Prisma.ProductWhereInput {
  const term = search.toLowerCase();
  const ruMatches = Object.entries(PRODUCT_NAMES_RU)
    .filter(([, ru]) => ru.toLowerCase().includes(term))
    .map(([en]) => en);
  return {
    OR: [{ name: { contains: search, mode: 'insensitive' } }, ...(ruMatches.length ? [{ name: { in: ruMatches } }] : [])],
  };
}

export class PricesService {
  /**
   * Price board: every offer of active products/suppliers, including stale/expired/out-of-stock ones
   * (flags tell the UI how to label them). Filtering is in SQL; sorting/pagination in memory because the
   * "name" sort uses the Russian display label. The catalogue is small (hundreds of offers).
   */
  async list(q: PriceBoardQuery): Promise<PriceBoardDto> {
    const productWhere: Prisma.ProductWhereInput = {
      isActive: true,
      ...(q.search ? searchWhere(q.search) : {}),
      ...(q.category ? { category: { slug: q.category } } : {}),
    };
    const where: Prisma.SupplierOfferWhereInput = {
      product: productWhere,
      supplier: { isActive: true },
      ...(q.supplierId ? { supplierId: q.supplierId } : {}),
      ...(q.inStock ? { availabilityStatus: { not: 'OUT_OF_STOCK' }, availableQuantity: { gt: 0 } } : {}),
      ...(q.maxMoq !== undefined ? { minOrderQuantity: { lte: q.maxMoq } } : {}),
    };

    const [offers, minPrices] = await Promise.all([
      prisma.supplierOffer.findMany({ where, include: boardInclude }),
      minPriceByProduct(),
    ]);

    const now = new Date();
    const rows: PriceBoardRowDto[] = offers.map((o) => {
      const min = minPrices.get(o.productId) ?? null;
      return {
        ...toOfferDto(o as unknown as OfferWithRelations, now),
        productImageUrl: o.product.imageUrl,
        categorySlug: o.product.category.slug as CategorySlug,
        categoryName: o.product.category.name,
        productMinPrice: min ? money(D(min)) : null,
        isCheapest: min !== null && isComparableUsable(o, now) && D(o.price).eq(D(min)),
      };
    });

    const byName = (a: PriceBoardRowDto, b: PriceBoardRowDto) =>
      a.productName.localeCompare(b.productName, 'ru') || Number(a.price) - Number(b.price);
    const cmp: Record<PriceBoardQuery['sort'], (a: PriceBoardRowDto, b: PriceBoardRowDto) => number> = {
      price_asc: (a, b) => D(a.price).comparedTo(D(b.price)) || byName(a, b),
      price_desc: (a, b) => D(b.price).comparedTo(D(a.price)) || byName(a, b),
      updated: (a, b) => b.lastUpdated.localeCompare(a.lastUpdated) || byName(a, b),
      name: byName,
    };
    rows.sort(cmp[q.sort]);

    const total = rows.length;
    const lastUpdated = rows.reduce<string | null>((m, r) => (m === null || r.lastUpdated > m ? r.lastUpdated : m), null);
    return {
      items: rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize),
      page: q.page,
      pageSize: q.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
      lastUpdated,
      isDemo: rows.some((r) => r.isDemo),
    };
  }

  /** One comparison row per active supplier, computed from usable offers only. */
  async suppliersSummary(): Promise<SupplierCompareRowDto[]> {
    const [suppliers, minPrices] = await Promise.all([
      prisma.supplier.findMany({
        where: { isActive: true },
        include: {
          _count: { select: { reviews: true } },
          offers: {
            where: { product: { isActive: true } },
            include: { product: { select: { unit: true, category: { select: { name: true } } } } },
          },
        },
        orderBy: { companyName: 'asc' },
      }),
      minPriceByProduct(),
    ]);

    const now = new Date();
    return suppliers.map((s) => {
      const usable = s.offers.filter((o) => isComparableUsable({ ...o, supplier: { isActive: s.isActive } }, now));
      const moqs = usable.map((o) => D(o.minOrderQuantity));
      const cheapestProducts = new Set(
        usable
          .filter((o) => {
            const min = minPrices.get(o.productId);
            return min !== undefined && D(o.price).eq(D(min));
          })
          .map((o) => o.productId),
      );
      return {
        id: s.id,
        companyName: s.companyName,
        district: s.district,
        deliveryZones: s.deliveryZones,
        rating: s.rating ? D(s.rating).toFixed(2) : null,
        reviewCount: s._count.reviews,
        verificationStatus: s.verificationStatus,
        isDemo: s.isDemo,
        offerCount: usable.length,
        categories: [...new Set(usable.map((o) => o.product.category.name))].sort((a, b) => a.localeCompare(b, 'ru')),
        minOrderMin: moqs.length ? qty(moqs.reduce((a, b) => (b.lt(a) ? b : a))) : null,
        minOrderMax: moqs.length ? qty(moqs.reduce((a, b) => (b.gt(a) ? b : a))) : null,
        deliveryCost: usable.length
          ? money(usable.map((o) => D(o.deliveryCost)).reduce((a, b) => (b.gt(a) ? b : a)))
          : null,
        deliveryDays: usable.length ? Math.max(...usable.map((o) => o.estimatedDeliveryDays)) : null,
        paymentTerms: null,
        cheapestCount: cheapestProducts.size,
      };
    });
  }
}
