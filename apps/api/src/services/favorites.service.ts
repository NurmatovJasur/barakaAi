import type { PrismaClient } from '@prisma/client';
import type { ProductSummaryDto } from '@smp/shared';
import { notFound } from '../utils/errors';
import type { ProductService } from './product.service';

export class FavoritesService {
  constructor(
    private readonly db: PrismaClient,
    private readonly products: ProductService,
  ) {}

  async ids(userId: string): Promise<string[]> {
    const rows = await this.db.favorite.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, select: { productId: true } });
    return rows.map((r) => r.productId);
  }

  async list(userId: string): Promise<ProductSummaryDto[]> {
    const ids = await this.ids(userId);
    if (ids.length === 0) return [];
    const page = await this.products.list({ page: 1, pageSize: 50, sort: 'name', ids, inStock: false });
    const order = new Map(ids.map((id, i) => [id, i]));
    return page.items.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  }

  async add(userId: string, productId: string): Promise<string[]> {
    const product = await this.db.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!product) throw notFound('Товар');
    await this.db.favorite.upsert({
      where: { userId_productId: { userId, productId } },
      create: { userId, productId },
      update: {},
    });
    return this.ids(userId);
  }

  async remove(userId: string, productId: string): Promise<string[]> {
    await this.db.favorite.deleteMany({ where: { userId, productId } });
    return this.ids(userId);
  }
}
