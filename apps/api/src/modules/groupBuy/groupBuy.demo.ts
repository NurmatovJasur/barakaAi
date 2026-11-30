/**
 * DEMO group buys. Fictional, flagged isDemo. Prices are derived from seeded supplier offers:
 * regularPrice = the chosen supplier's current offer price, wholesalePrice = regular × 0.9 (rounded).
 * Shared by prisma/seed.ts (full reseed) and scripts/seed-group-buys.ts (existing DB).
 */
import type { PrismaClient } from '@prisma/client';
import { productLabel, UNIT_LABELS } from '@smp/shared';

const WHOLESALE_FACTOR = 0.9;
const PREFERRED_SUPPLIER = 'Ташкент Оптторг';

interface DemoSpec {
  product: string;
  target: number;
  minShare: number;
  daysLeft: number;
  /** Share weights of demo participants; their sum is scaled to `progress × target`. */
  weights: number[];
  progress: number;
  description: string;
}

const SPECS: DemoSpec[] = [
  {
    product: 'Sugar',
    target: 1000,
    minShare: 50,
    daysLeft: 5,
    weights: [3, 2, 2, 1, 2],
    progress: 0.62,
    description: 'Сахар-песок мешками по 50 кг. Оптовая цена действует при наборе всего объёма.',
  },
  {
    product: 'Rice',
    target: 800,
    minShare: 25,
    daysLeft: 7,
    weights: [2, 1, 1, 2],
    progress: 0.45,
    description: 'Рис девзира, мешки по 25 кг. Одна поставка на все магазины-участники.',
  },
  {
    product: 'Sunflower Oil',
    target: 600,
    minShare: 20,
    daysLeft: 3,
    weights: [3, 2, 1, 2, 1, 1],
    progress: 0.8,
    description: 'Масло подсолнечное рафинированное, бутылки по 5 л. Доставка одной машиной.',
  },
  {
    product: 'Potatoes',
    target: 2000,
    minShare: 100,
    daysLeft: 10,
    weights: [2, 1, 1],
    progress: 0.38,
    description: 'Картофель столовый в мешках по 50 кг. Цена фиксируется при наборе объёма.',
  },
];

const SHOPS = [
  'Магазин «Ташкент-Сити»',
  'Минимаркет «Чиланзар»',
  'Магазин «Юнусабад-Фуд»',
  'Лавка «Олмазор»',
  'Магазин «Мирабад»',
  'Супермаркет «Сергели»',
  'Магазин «Бодомзор»',
];

const roundTo = (v: number, step: number) => Math.round(v / step) * step;

/** Splits `total` by weights into multiples of `step`, each ≥ step. */
function split(total: number, weights: number[], step: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => Math.max(step, roundTo((total * w) / sum, step)));
}

/** Creates the demo group buys. Returns the number created (skips products without offers). */
export async function createDemoGroupBuys(prisma: PrismaClient, now = new Date()): Promise<number> {
  let created = 0;
  for (const [i, spec] of SPECS.entries()) {
    const product = await prisma.product.findUnique({ where: { name: spec.product } });
    if (!product) continue;
    // Prefer the big wholesaler; fall back to the cheapest supplier carrying the product.
    const offer =
      (await prisma.supplierOffer.findFirst({
        where: { productId: product.id, supplier: { companyName: PREFERRED_SUPPLIER } },
      })) ??
      (await prisma.supplierOffer.findFirst({ where: { productId: product.id }, orderBy: { price: 'asc' } }));
    if (!offer) continue;

    const regular = Number(offer.price);
    const step = regular >= 10_000 ? 100 : 50;
    const wholesale = roundTo(regular * WHOLESALE_FACTOR, step);
    const shares = split(spec.target * spec.progress, spec.weights, spec.minShare);
    const label = productLabel(spec.product);

    await prisma.groupBuy.create({
      data: {
        productId: product.id,
        supplierId: offer.supplierId,
        title: `${label} — ${spec.target.toLocaleString('ru-RU')} ${UNIT_LABELS[offer.unit]} по оптовой цене`,
        description: spec.description,
        unit: offer.unit,
        targetQuantity: spec.target,
        regularPrice: regular,
        wholesalePrice: wholesale,
        minShare: spec.minShare,
        deadline: new Date(now.getTime() + spec.daysLeft * 86_400_000),
        isDemo: true,
        participants: {
          create: shares.map((quantity, k) => ({
            userId: null,
            businessName: SHOPS[(i * 2 + k) % SHOPS.length]!,
            quantity,
            isDemo: true,
            joinedAt: new Date(now.getTime() - (k + 1) * 9 * 3_600_000),
          })),
        },
      },
    });
    created++;
  }
  return created;
}
