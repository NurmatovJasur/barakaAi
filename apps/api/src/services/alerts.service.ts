import type { PrismaClient } from '@prisma/client';
import type { PriceAlertDto, PriceAlertsDto } from '@smp/shared';
import { freshnessPolicy } from '../config/env';
import { money } from '../utils/decimal';
import { freshnessOf } from '../utils/freshness';
import type { PriceIntelligenceService } from './priceIntelligence.service';

const PERIOD_DAYS = 7;

const uzs = (v: { toString(): string }) =>
  `${Math.round(Number(v.toString())).toLocaleString('ru-RU').replace(/\s/g, ' ')} сум`;

/**
 * Price alerts derived from stored price history — nothing is invented:
 * price moves over the last 7 days above a threshold, plus stale/expired offers for products the
 * user actually buys. Read state is kept on the client.
 */
export class AlertsService {
  constructor(
    private readonly db: PrismaClient,
    private readonly prices: PriceIntelligenceService,
  ) {}

  async list(userId: string, minPercent: number): Promise<PriceAlertsDto> {
    const now = new Date();
    const [changes, basketItems, purchaseItems] = await Promise.all([
      this.prices.periodChanges(PERIOD_DAYS),
      this.db.basketItem.findMany({ where: { basket: { userId } }, select: { productId: true } }),
      this.db.purchaseItem.findMany({
        where: { purchase: { userId } },
        select: { productId: true },
        distinct: ['productId'],
      }),
    ]);
    const relevant = new Set([...basketItems, ...purchaseItems].map((i) => i.productId));

    const usable = (c: (typeof changes)[number]) =>
      c.availabilityStatus !== 'OUT_OF_STOCK' &&
      (c.dataQualityStatus === 'VALID' || c.dataQualityStatus === 'WARNING') &&
      (!c.expiresAt || c.expiresAt > now);
    const minByProduct = new Map<string, number>();
    for (const c of changes) {
      if (!usable(c)) continue;
      const p = Number(c.to);
      if (!minByProduct.has(c.productId) || p < minByProduct.get(c.productId)!) minByProduct.set(c.productId, p);
    }

    const items: PriceAlertDto[] = [];
    for (const c of changes) {
      const base = {
        productId: c.productId,
        productName: c.productName,
        supplierId: c.supplierId,
        supplierName: c.supplierName,
        unit: c.unit,
        currentPrice: money(c.to),
        relevant: relevant.has(c.productId),
        isDemo: true,
      };
      const day = c.lastUpdated.toISOString().slice(0, 10);

      if (Math.abs(c.changePercent) >= minPercent && usable(c)) {
        const up = c.changePercent > 0;
        const isBestPrice = !up && Number(c.to) === minByProduct.get(c.productId);
        items.push({
          ...base,
          id: `${up ? 'UP' : 'DOWN'}:${c.offerId}:${day}`,
          kind: up ? 'PRICE_UP' : 'PRICE_DOWN',
          previousPrice: money(c.from),
          changePercent: c.changePercent,
          at: c.lastUpdated.toISOString(),
          isBestPrice,
          message:
            `Цена на «${c.productName}» у ${c.supplierName} ${up ? 'выросла' : 'снизилась'} на ${Math.abs(c.changePercent)}% ` +
            `за ${PERIOD_DAYS} дней: ${uzs(c.from)} → ${uzs(c.to)}.` +
            (isBestPrice ? ' Теперь это самая низкая цена среди актуальных предложений.' : ''),
        });
      }

      // Data-quality alerts only for products the user buys, to keep the feed useful
      if (!relevant.has(c.productId)) continue;
      if (c.expiresAt && c.expiresAt <= now) {
        items.push({
          ...base,
          id: `EXPIRED:${c.offerId}:${c.expiresAt.toISOString().slice(0, 10)}`,
          kind: 'OFFER_EXPIRED',
          previousPrice: null,
          changePercent: null,
          at: c.expiresAt.toISOString(),
          isBestPrice: false,
          message: `Предложение ${c.supplierName} на «${c.productName}» истекло и не участвует в оптимизации.`,
        });
      } else if (freshnessOf(c.lastUpdated, now, freshnessPolicy) === 'STALE') {
        items.push({
          ...base,
          id: `STALE:${c.offerId}:${day}`,
          kind: 'STALE_PRICE',
          previousPrice: null,
          changePercent: null,
          at: c.lastUpdated.toISOString(),
          isBestPrice: false,
          message: `Цена ${c.supplierName} на «${c.productName}» не обновлялась более ${freshnessPolicy.staleHours} ч — уточните у поставщика.`,
        });
      }
    }

    const weight = (a: PriceAlertDto) =>
      (a.relevant ? 1000 : 0) + (a.isBestPrice ? 100 : 0) + Math.abs(a.changePercent ?? 0);
    items.sort((a, b) => weight(b) - weight(a) || b.at.localeCompare(a.at));

    return {
      items,
      minPercent,
      periodDays: PERIOD_DAYS,
      disclaimer: 'Уведомления построены на демонстрационной истории цен и не отражают реальный рынок.',
    };
  }
}
