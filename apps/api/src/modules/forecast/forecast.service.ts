import type { PrismaClient } from '@prisma/client';
import { UNIT_LABELS, productLabel, type CategorySlug, type Unit } from '@smp/shared';
import { prisma } from '../../config/prisma';
import { notFound } from '../../utils/errors';
import {
  forecastDemand,
  overstockRisk,
  recommendQuantity,
  shortageRisk,
  type Confidence,
  type ForecastResult,
  type Observation,
  type RiskLevel,
  type Trend,
  type WeeklyPoint,
} from './forecast.model';

export interface ForecastRowDto {
  productId: string;
  productName: string;
  unit: Unit;
  imageUrl: string | null;
  categorySlug: CategorySlug;
  lastPurchaseAt: string | null;
  avgWeekly: number;
  forecast7d: number | null;
  forecast30d: number | null;
  trend: Trend;
  recommendedQty: number | null;
  shortageRisk: RiskLevel;
  overstockRisk: RiskLevel;
  isDemo: boolean;
  dataSufficient: boolean;
  weeksOfData: number;
  nonZeroWeeks: number;
}

export interface ForecastListDto {
  items: ForecastRowDto[];
  /** True when the list is a demo scenario (the user has no purchases yet). */
  isDemo: boolean;
  demoReason: string | null;
  generatedAt: string;
}

export interface ForecastDetailDto extends ForecastRowDto {
  history: WeeklyPoint[];
  forecast: WeeklyPoint[];
  confidence: Confidence | null;
  recommendation: string;
  demoReason: string | null;
  /** Set when there is no data to forecast; the UI shows an empty state. */
  explanation: string | null;
  method: string;
}

type ProductInfo = {
  id: string;
  name: string;
  unit: Unit;
  imageUrl: string | null;
  categorySlug: CategorySlug;
};

type ItemRow = {
  productId: string;
  quantity: number;
  date: Date;
  isDemo: boolean;
  /** Owner of the purchase — used to average the demo scenario per demo shop. */
  userId: string;
};

const METHOD =
  'Экспоненциальное сглаживание Хольта (α = 0,5, β = 0,3) по недельным суммам ваших закупок. Это не прогноз рынка.';
const DEMO_NO_PURCHASES =
  'У вас ещё нет закупок. Показан демонстрационный сценарий: средняя демо-закупка по сохранённым демо-заказам.';
const DEMO_NO_PRODUCT =
  'Вы ещё не закупали этот товар. Показан демонстрационный сценарий по сохранённым демо-заказам.';
const DEMO_OWN = 'Прогноз построен на демонстрационных закупках вашего аккаунта.';

const RISK_ORDER: Record<RiskLevel, number> = { high: 2, medium: 1, low: 0 };

export class ForecastService {
  constructor(
    private readonly db: PrismaClient = prisma,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(userId: string): Promise<ForecastListDto> {
    const now = this.now();
    let items = await this.items({ userId });
    let demo = false;
    if (items.length === 0) {
      items = await this.items({ demoOnly: true });
      demo = items.length > 0;
    }
    const byProduct = groupBy(items, (i) => i.productId);
    const products = await this.products([...byProduct.keys()]);
    const moqs = await this.moqs(products);

    const rows: ForecastRowDto[] = [];
    for (const p of products) {
      const rowItems = byProduct.get(p.id) ?? [];
      const r = forecastDemand(observations(rowItems, demo), now);
      rows.push(toRow(p, r, rowItems, moqs.get(p.id) ?? [], demo));
    }
    rows.sort(
      (a, b) =>
        RISK_ORDER[b.shortageRisk] - RISK_ORDER[a.shortageRisk] ||
        Number(b.dataSufficient) - Number(a.dataSufficient) ||
        (b.forecast7d ?? -1) - (a.forecast7d ?? -1) ||
        a.productName.localeCompare(b.productName, 'ru'),
    );
    return {
      items: rows,
      isDemo: demo,
      demoReason: demo ? DEMO_NO_PURCHASES : null,
      generatedAt: now.toISOString(),
    };
  }

  async detail(userId: string, productId: string): Promise<ForecastDetailDto> {
    const now = this.now();
    const [product] = await this.products([productId]);
    if (!product) throw notFound('Товар');

    let items = await this.items({ userId, productId });
    let demo = false;
    let demoReason: string | null = null;
    if (items.length === 0) {
      items = await this.items({ demoOnly: true, productId });
      demo = true;
      const hasAny = await this.db.purchaseItem.count({
        where: { purchase: { userId, status: { not: 'CANCELLED' } } },
      });
      demoReason = hasAny ? DEMO_NO_PRODUCT : DEMO_NO_PURCHASES;
    }
    const moqs = await this.moqs([product]);
    const r = forecastDemand(observations(items, demo), now);
    const row = toRow(product, r, items, moqs.get(product.id) ?? [], demo);
    if (!demo && row.isDemo && items.some((i) => i.isDemo)) demoReason = DEMO_OWN;

    const explanation =
      items.length === 0
        ? 'Нет сохранённых закупок этого товара — ни ваших, ни демонстрационных. Прогноз появится после первых закупок.'
        : r.forecast7d == null
          ? `Для прогноза нужно минимум 6 недель истории, сейчас ${r.history.length}. Продолжайте оформлять закупки через BarakaAI.`
          : null;

    return {
      ...row,
      history: r.history,
      forecast: r.forecast,
      confidence: r.confidence,
      recommendation: recommendationText(row, r),
      demoReason,
      explanation,
      method: METHOD,
    };
  }

  /** Purchased items (not cancelled), product unit only — quantities in other units are not mixed. */
  private async items(q: { userId?: string; productId?: string; demoOnly?: boolean }): Promise<ItemRow[]> {
    const rows = await this.db.purchaseItem.findMany({
      where: {
        ...(q.productId ? { productId: q.productId } : {}),
        purchase: {
          status: { not: 'CANCELLED' },
          ...(q.userId ? { userId: q.userId } : {}),
          ...(q.demoOnly ? { isDemo: true } : {}),
        },
      },
      select: {
        productId: true,
        unit: true,
        quantity: true,
        product: { select: { unit: true } },
        purchase: { select: { createdAt: true, isDemo: true, userId: true } },
      },
    });
    return rows
      .filter((r) => r.unit === r.product.unit)
      .map((r) => ({
        productId: r.productId,
        quantity: Number(r.quantity.toString()),
        date: r.purchase.createdAt,
        isDemo: r.purchase.isDemo,
        userId: r.purchase.userId,
      }));
  }

  private async products(ids: string[]): Promise<ProductInfo[]> {
    if (ids.length === 0) return [];
    const rows = await this.db.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, unit: true, imageUrl: true, category: { select: { slug: true } } },
    });
    return rows.map((p) => ({
      id: p.id,
      name: productLabel(p.name),
      unit: p.unit as Unit,
      imageUrl: p.imageUrl,
      categorySlug: p.category.slug as CategorySlug,
    }));
  }

  /** Minimum order quantities of usable offers (in stock, valid data, not expired, active supplier, product unit). */
  private async moqs(products: ProductInfo[]): Promise<Map<string, number[]>> {
    const out = new Map<string, number[]>();
    if (products.length === 0) return out;
    const unitOf = new Map(products.map((p) => [p.id, p.unit]));
    const now = this.now();
    const offers = await this.db.supplierOffer.findMany({
      where: {
        productId: { in: products.map((p) => p.id) },
        availabilityStatus: { not: 'OUT_OF_STOCK' },
        dataQualityStatus: { in: ['VALID', 'WARNING'] },
        supplier: { isActive: true },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { productId: true, unit: true, minOrderQuantity: true },
    });
    for (const o of offers) {
      if (o.unit !== unitOf.get(o.productId)) continue;
      const list = out.get(o.productId) ?? [];
      list.push(Number(o.minOrderQuantity.toString()));
      out.set(o.productId, list);
    }
    return out;
  }
}

function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    const list = m.get(k);
    if (list) list.push(x);
    else m.set(k, [x]);
  }
  return m;
}

/**
 * Observations for the model. For the demo scenario, demo purchases of all demo shops are pooled
 * and every quantity is divided by the number of distinct demo shops that bought the product —
 * an "average demo shop" built only from stored demo orders (deterministic, nothing invented).
 */
function observations(items: ItemRow[], demoScenario: boolean): Observation[] {
  const shops = demoScenario ? Math.max(1, new Set(items.map((i) => i.userId)).size) : 1;
  return items.map((i) => ({ date: i.date, quantity: i.quantity / shops }));
}

function toRow(p: ProductInfo, r: ForecastResult, items: ItemRow[], moqs: number[], demo: boolean): ForecastRowDto {
  const last = items.reduce<Date | null>((a, i) => (a == null || i.date > a ? i.date : a), null);
  return {
    productId: p.id,
    productName: p.name,
    unit: p.unit,
    imageUrl: p.imageUrl,
    categorySlug: p.categorySlug,
    lastPurchaseAt: last ? last.toISOString() : null,
    avgWeekly: r.avgWeekly,
    forecast7d: r.forecast7d,
    forecast30d: r.forecast30d,
    trend: r.trend,
    recommendedQty: recommendQuantity(r.forecast7d, moqs),
    shortageRisk: shortageRisk(r.trend, r.forecast7d, r.recentAvg),
    overstockRisk: overstockRisk(r.trend, r.forecast7d, r.recentAvg),
    isDemo: demo || items.some((i) => i.isDemo) || !r.dataSufficient,
    dataSufficient: r.dataSufficient,
    weeksOfData: r.history.length,
    nonZeroWeeks: r.nonZeroWeeks,
  };
}

const fmt = (n: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(n);

/** Plain-Russian advice built by fixed rules from the numbers above. */
export function recommendationText(row: ForecastRowDto, r: ForecastResult): string {
  const name = row.productName.toLowerCase();
  const u = UNIT_LABELS[row.unit];
  if (r.history.length === 0) return 'Недостаточно данных для рекомендации.';
  if (row.forecast7d == null) {
    return `По «${row.productName}» пока мало истории для прогноза. Средняя закупка — ${fmt(row.avgWeekly)} ${u} в неделю.`;
  }
  const parts: string[] = [];
  if (row.shortageRisk === 'high') {
    parts.push(
      `Ожидаемый спрос на ${name} может увеличиться: около ${fmt(row.forecast7d)} ${u} за 7 дней против ${fmt(r.recentAvg)} ${u} в среднем за последние недели. Рекомендуется проверить остатки и рассмотреть увеличение следующей закупки.`,
    );
  } else if (row.overstockRisk === 'high') {
    parts.push(
      `Спрос на ${name} снижается: около ${fmt(row.forecast7d)} ${u} за 7 дней против ${fmt(r.recentAvg)} ${u} в среднем. Есть риск излишков — рассмотрите уменьшение следующей закупки.`,
    );
  } else if (row.trend === 'up') {
    parts.push(`Спрос на ${name} немного растёт. Ожидается около ${fmt(row.forecast7d)} ${u} за 7 дней.`);
  } else if (row.trend === 'down') {
    parts.push(`Спрос на ${name} немного снижается. Ожидается около ${fmt(row.forecast7d)} ${u} за 7 дней.`);
  } else {
    parts.push(`Спрос на ${name} стабилен: около ${fmt(row.forecast7d)} ${u} за 7 дней. Можно закупать в обычном объёме.`);
  }
  if (row.recommendedQty != null) {
    parts.push(`Рекомендуемый объём закупки на неделю — ${fmt(row.recommendedQty)} ${u} (с учётом минимального заказа поставщиков).`);
  }
  if (!row.dataSufficient) {
    parts.push('Внимание: закупок было мало (меньше 4 недель с покупками), прогноз ориентировочный.');
  }
  return parts.join(' ');
}
