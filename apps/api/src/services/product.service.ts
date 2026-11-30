import { Prisma, type PrismaClient } from '@prisma/client';
import {
  PRODUCT_NAMES_RU,
  productLabel,
  type CategorySlug,
  type Paginated,
  type ProductDetailDto,
  type ProductListQuery,
  type ProductSummaryDto,
  type Unit,
} from '@smp/shared';
import { usableOfferSql } from '../repositories/offer.repository';
import { D, money, qty } from '../utils/decimal';
import { notFound } from '../utils/errors';
import { paginated } from '../utils/http';

interface ProductRow {
  id: string;
  name: string;
  description: string | null;
  unit: Unit;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  categoryId: string;
  categorySlug: CategorySlug;
  categoryName: string;
  offerCount: number;
  minPrice: string | null;
  avgPrice: string | null;
  maxPrice: string | null;
  minOrder: string | null;
  totalAvailable: string | null;
  purchaseCount: number;
  priceUpdatedAt: Date | null;
}

// Sort by the Russian display name shown in the UI, falling back to the DB name.
const displayName = Prisma.sql`COALESCE(CASE p.name ${Prisma.join(
  Object.entries(PRODUCT_NAMES_RU).map(([en, ru]) => Prisma.sql`WHEN ${en} THEN ${ru}`),
  ' ',
)} END, p.name)`;

const ORDER: Record<ProductListQuery['sort'], Prisma.Sql> = {
  name: Prisma.sql`${displayName} ASC`,
  price_asc: Prisma.sql`MIN(o.price) ASC NULLS LAST, ${displayName} ASC`,
  price_desc: Prisma.sql`MIN(o.price) DESC NULLS LAST, ${displayName} ASC`,
  popular: Prisma.sql`pc.n DESC NULLS LAST, COUNT(o.id) DESC, ${displayName} ASC`,
};

function toDto(r: ProductRow): ProductDetailDto {
  return {
    id: r.id,
    name: productLabel(r.name),
    description: r.description,
    category: { id: r.categoryId, slug: r.categorySlug, name: r.categoryName },
    unit: r.unit,
    imageUrl: r.imageUrl,
    offerCount: Number(r.offerCount),
    minPrice: r.minPrice ? money(D(r.minPrice)) : null,
    avgPrice: r.avgPrice ? money(D(r.avgPrice)) : null,
    maxPrice: r.maxPrice ? money(D(r.maxPrice)) : null,
    minOrderQuantity: r.minOrder ? qty(D(r.minOrder)) : null,
    totalAvailable: r.totalAvailable ? qty(D(r.totalAvailable)) : null,
    purchaseCount: Number(r.purchaseCount ?? 0),
    priceUpdatedAt: r.priceUpdatedAt?.toISOString() ?? null,
    isActive: r.isActive,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export class ProductService {
  constructor(private readonly db: PrismaClient) {}

  private baseSelect(where: Prisma.Sql, having: Prisma.Sql = Prisma.sql`TRUE`) {
    return Prisma.sql`
      SELECT p.id, p.name, p.description, p.unit::text AS unit, p."imageUrl", p."isActive",
             p."createdAt", p."updatedAt",
             c.id AS "categoryId", c.slug AS "categorySlug", c.name AS "categoryName",
             COUNT(o.id)::int AS "offerCount",
             MIN(o.price)::text AS "minPrice",
             AVG(o.price)::text AS "avgPrice",
             MAX(o.price)::text AS "maxPrice",
             MIN(o."minOrderQuantity")::text AS "minOrder",
             SUM(o."availableQuantity")::text AS "totalAvailable",
             COALESCE(MAX(pc.n), 0)::int AS "purchaseCount",
             MAX(o."lastUpdated") AS "priceUpdatedAt"
      FROM "Product" p
      JOIN "ProductCategory" c ON c.id = p."categoryId"
      LEFT JOIN (
        SELECT "productId", COUNT(*)::int AS n FROM "PurchaseItem" GROUP BY "productId"
      ) pc ON pc."productId" = p.id
      LEFT JOIN "SupplierOffer" o
        ON o."productId" = p.id AND o.unit = p.unit AND o.currency = 'UZS' AND ${usableOfferSql}
      WHERE ${where}
      GROUP BY p.id, c.id, pc.n
      HAVING ${having}`;
  }

  async list(q: ProductListQuery): Promise<Paginated<ProductSummaryDto>> {
    const conds: Prisma.Sql[] = [Prisma.sql`p."isActive" = true`];
    if (q.search) {
      const term = q.search.toLowerCase();
      // Match English DB name and Russian display name
      const ruMatches = Object.entries(PRODUCT_NAMES_RU)
        .filter(([, ru]) => ru.toLowerCase().includes(term))
        .map(([en]) => en);
      const like = `%${q.search.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
      conds.push(
        ruMatches.length
          ? Prisma.sql`(p.name ILIKE ${like} OR p.name IN (${Prisma.join(ruMatches)}))`
          : Prisma.sql`p.name ILIKE ${like}`,
      );
    }
    if (q.category) conds.push(Prisma.sql`c.slug = ${q.category}`);
    if (q.ids?.length) conds.push(Prisma.sql`p.id IN (${Prisma.join(q.ids.map((i) => Prisma.sql`${i}::uuid`))})`);
    const where = Prisma.join(conds, ' AND ');
    const having = q.inStock ? Prisma.sql`COUNT(o.id) > 0` : Prisma.sql`TRUE`;

    const [rows, countRows] = await Promise.all([
      this.db.$queryRaw<ProductRow[]>`
        ${this.baseSelect(where, having)}
        ORDER BY ${ORDER[q.sort]}
        LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`,
      this.db.$queryRaw<{ n: number }[]>`
        SELECT COUNT(*)::int AS n FROM (${this.baseSelect(where, having)}) t`,
    ]);
    return paginated(rows.map(toDto), q.page, q.pageSize, Number(countRows[0]?.n ?? 0));
  }

  async get(id: string): Promise<ProductDetailDto> {
    const rows = await this.db.$queryRaw<ProductRow[]>`${this.baseSelect(Prisma.sql`p.id = ${id}::uuid`)}`;
    if (!rows[0]) throw notFound('Товар');
    return toDto(rows[0]);
  }

  /**
   * "Often bought together": products that appear in the same purchases as the given ones,
   * ranked by co-occurrence. Based only on stored purchases.
   */
  async related(ids: string[], limit: number): Promise<ProductSummaryDto[]> {
    const idList = Prisma.join(ids.map((i) => Prisma.sql`${i}::uuid`));
    const ranked = await this.db.$queryRaw<{ productId: string; n: number }[]>`
      SELECT b."productId", COUNT(DISTINCT b."purchaseId")::int AS n
      FROM "PurchaseItem" a
      JOIN "PurchaseItem" b ON b."purchaseId" = a."purchaseId" AND b."productId" <> a."productId"
      WHERE a."productId" IN (${idList}) AND b."productId" NOT IN (${idList})
      GROUP BY b."productId"
      ORDER BY n DESC
      LIMIT ${limit}`;
    if (ranked.length === 0) return [];
    const rows = await this.db.$queryRaw<ProductRow[]>`
      ${this.baseSelect(Prisma.sql`p."isActive" AND p.id IN (${Prisma.join(ranked.map((r) => Prisma.sql`${r.productId}::uuid`))})`)}`;
    const order = new Map(ranked.map((r, i) => [r.productId, i]));
    return rows.map(toDto).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  }

  /** Min usable price per product (for basket estimates). */
  async minPrices(ids: string[]): Promise<Map<string, { minPrice: string | null; offerCount: number }>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db.$queryRaw<ProductRow[]>`
      ${this.baseSelect(Prisma.sql`p.id IN (${Prisma.join(ids.map((i) => Prisma.sql`${i}::uuid`))})`)}`;
    return new Map(rows.map((r) => [r.id, { minPrice: r.minPrice, offerCount: Number(r.offerCount) }]));
  }
}
