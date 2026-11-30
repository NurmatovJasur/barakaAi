import { productLabel } from '@smp/shared';
import { prisma } from '../../config/prisma';
import { freshnessPolicy } from '../../config/env';
import { usableOfferWhere } from '../../repositories/offer.repository';
import { D, money } from '../../utils/decimal';
import { badRequest, conflict, notFound } from '../../utils/errors';
import { MAX_RULES_PER_USER, cheapest, isMatched, staleCutoff } from './priceRules.helpers';

/**
 * User-defined price-drop rules ("notify me when X costs ≤ N сум").
 *
 * IMPORTANT: there is NO background job. Rules are evaluated only
 *  - when the user calls POST /api/price-rules/check ("Проверить сейчас"), and
 *  - when the rule list is fetched (currentBestPrice / matchedNow are computed live from the
 *    current offers, so demo-data price updates are reflected immediately).
 * Trigger history rows are written only by check().
 */

const NO_SUPPLIER_LABEL = 'Все поставщики';

export interface CreateRuleInput {
  productId: string;
  supplierId: string | null;
  targetPrice: number;
}

export interface UpdateRuleInput {
  active?: boolean;
  targetPrice?: number;
}

/** Usable, non-STALE offers for the given products — one query, no N+1. */
async function matchableOffers(productIds: string[]) {
  if (productIds.length === 0) return [];
  const now = new Date();
  return prisma.supplierOffer.findMany({
    where: {
      ...usableOfferWhere(),
      productId: { in: productIds },
      lastUpdated: { gte: staleCutoff(now, freshnessPolicy.staleHours) },
    },
    select: {
      id: true,
      productId: true,
      supplierId: true,
      price: true,
      unit: true,
      supplier: { select: { companyName: true } },
    },
  });
}

type MatchableOffer = Awaited<ReturnType<typeof matchableOffers>>[number];

function offersForRule(
  offers: MatchableOffer[],
  rule: { productId: string; supplierId: string | null; product: { unit: string } },
) {
  return offers.filter(
    (o) =>
      o.productId === rule.productId &&
      o.unit === rule.product.unit &&
      (rule.supplierId == null || o.supplierId === rule.supplierId),
  );
}

const ruleInclude = {
  product: { select: { name: true, unit: true, imageUrl: true } },
  supplier: { select: { companyName: true } },
  _count: { select: { triggers: true } },
} as const;

async function listRules(userId: string) {
  const rules = await prisma.priceAlertRule.findMany({
    where: { userId },
    include: ruleInclude,
    orderBy: { createdAt: 'desc' },
  });
  const offers = await matchableOffers([...new Set(rules.map((r) => r.productId))]);
  return rules.map((r) => {
    const best = cheapest(offersForRule(offers, r));
    return {
      id: r.id,
      productId: r.productId,
      productName: productLabel(r.product.name),
      unit: r.product.unit,
      imageUrl: r.product.imageUrl,
      supplierId: r.supplierId,
      supplierName: r.supplier?.companyName ?? NO_SUPPLIER_LABEL,
      targetPrice: money(D(r.targetPrice)),
      active: r.active,
      lastChecked: r.lastChecked?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      currentBestPrice: best ? money(D(best.price)) : null,
      matchedNow: isMatched(best?.price, r.targetPrice),
      triggerCount: r._count.triggers,
    };
  });
}

export const priceRulesService = {
  list: listRules,

  async create(userId: string, input: CreateRuleInput) {
    const product = await prisma.product.findUnique({
      where: { id: input.productId },
      select: { id: true },
    });
    if (!product) throw notFound('Товар');
    if (input.supplierId) {
      const supplier = await prisma.supplier.findUnique({
        where: { id: input.supplierId },
        select: { id: true },
      });
      if (!supplier) throw notFound('Поставщик');
      const offer = await prisma.supplierOffer.findFirst({
        where: { supplierId: input.supplierId, productId: input.productId },
        select: { id: true },
      });
      if (!offer) throw badRequest('У этого поставщика нет предложения по выбранному товару');
    }

    const count = await prisma.priceAlertRule.count({ where: { userId } });
    if (count >= MAX_RULES_PER_USER) {
      throw badRequest(`Можно создать не более ${MAX_RULES_PER_USER} ценовых уведомлений`);
    }
    const duplicate = await prisma.priceAlertRule.findFirst({
      where: {
        userId,
        productId: input.productId,
        supplierId: input.supplierId,
        targetPrice: D(input.targetPrice).toFixed(2),
      },
      select: { id: true },
    });
    if (duplicate) throw conflict('Такое уведомление уже существует');

    const rule = await prisma.priceAlertRule.create({
      data: {
        userId,
        productId: input.productId,
        supplierId: input.supplierId,
        targetPrice: D(input.targetPrice).toFixed(2),
      },
    });
    return (await listRules(userId)).find((r) => r.id === rule.id)!;
  },

  async update(userId: string, id: string, input: UpdateRuleInput) {
    const owned = await prisma.priceAlertRule.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!owned) throw notFound('Уведомление');
    await prisma.priceAlertRule.update({
      where: { id },
      data: {
        ...(input.active !== undefined && { active: input.active }),
        ...(input.targetPrice !== undefined && { targetPrice: D(input.targetPrice).toFixed(2) }),
      },
    });
    return (await listRules(userId)).find((r) => r.id === id)!;
  },

  async remove(userId: string, id: string) {
    const { count } = await prisma.priceAlertRule.deleteMany({ where: { id, userId } });
    if (count === 0) throw notFound('Уведомление');
    return { ok: true };
  },

  /**
   * Manual check — runs ONLY when the user asks (button "Проверить сейчас").
   * For every active rule, records a trigger per matching offer+price; repeats of the same
   * (rule, offer, price) are skipped thanks to the unique index + skipDuplicates.
   */
  async check(userId: string) {
    const rules = await prisma.priceAlertRule.findMany({
      where: { userId, active: true },
      include: { product: { select: { name: true, unit: true } } },
    });
    if (rules.length === 0) return { checkedRules: 0, newTriggers: [] };

    const offers = await matchableOffers([...new Set(rules.map((r) => r.productId))]);
    const candidates = rules.flatMap((rule) =>
      offersForRule(offers, rule)
        .filter((o) => isMatched(o.price, rule.targetPrice))
        .map((o) => ({ rule, offer: o, price: money(D(o.price)) })),
    );

    const key = (ruleId: string, offerId: string, price: string) => `${ruleId}|${offerId}|${price}`;
    const existing = candidates.length
      ? await prisma.priceAlertTrigger.findMany({
          where: {
            ruleId: { in: rules.map((r) => r.id) },
            offerId: { in: [...new Set(candidates.map((c) => c.offer.id))] },
          },
          select: { ruleId: true, offerId: true, price: true },
        })
      : [];
    const seen = new Set(existing.map((e) => key(e.ruleId, e.offerId, money(D(e.price)))));
    const fresh = candidates.filter((c) => !seen.has(key(c.rule.id, c.offer.id, c.price)));

    const now = new Date();
    await prisma.$transaction([
      prisma.priceAlertTrigger.createMany({
        data: fresh.map((c) => ({
          ruleId: c.rule.id,
          offerId: c.offer.id,
          supplierId: c.offer.supplierId,
          price: c.price,
          triggeredAt: now,
        })),
        skipDuplicates: true,
      }),
      prisma.priceAlertRule.updateMany({
        where: { id: { in: rules.map((r) => r.id) } },
        data: { lastChecked: now },
      }),
    ]);

    return {
      checkedRules: rules.length,
      newTriggers: fresh.map((c) => ({
        ruleId: c.rule.id,
        productId: c.rule.productId,
        productName: productLabel(c.rule.product.name),
        supplierId: c.offer.supplierId,
        supplierName: c.offer.supplier.companyName,
        price: c.price,
        unit: c.rule.product.unit,
        targetPrice: money(D(c.rule.targetPrice)),
        triggeredAt: now.toISOString(),
      })),
    };
  },

  async triggers(userId: string) {
    const rows = await prisma.priceAlertTrigger.findMany({
      where: { rule: { userId } },
      orderBy: { triggeredAt: 'desc' },
      take: 50,
      include: { rule: { include: { product: { select: { name: true, unit: true } } } } },
    });
    const supplierIds = [...new Set(rows.map((r) => r.supplierId))];
    const suppliers = supplierIds.length
      ? await prisma.supplier.findMany({
          where: { id: { in: supplierIds } },
          select: { id: true, companyName: true },
        })
      : [];
    const names = new Map(suppliers.map((s) => [s.id, s.companyName]));
    return rows.map((r) => ({
      id: r.id,
      ruleId: r.ruleId,
      productId: r.rule.productId,
      productName: productLabel(r.rule.product.name),
      supplierName: names.get(r.supplierId) ?? 'Поставщик удалён',
      price: money(D(r.price)),
      unit: r.rule.product.unit,
      targetPrice: money(D(r.rule.targetPrice)),
      triggeredAt: r.triggeredAt.toISOString(),
    }));
  },
};
