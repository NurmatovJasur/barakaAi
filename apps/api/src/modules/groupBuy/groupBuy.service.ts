import type { Prisma, Unit } from '@prisma/client';
import { productLabel } from '@smp/shared';
import { prisma } from '../../config/prisma';
import { AppError, badRequest, notFound } from '../../utils/errors';
import { D, Decimal, money, qty } from '../../utils/decimal';

/** Hard cap for a single share (same as basket limit). */
export const MAX_SHARE = 100_000;
/** Total collected volume may exceed the target by at most this factor. */
export const OVERFILL_FACTOR = 1.5;
/** Closed group buys stay visible in the list for this long. */
const RECENTLY_CLOSED_DAYS = 7;

export type GroupBuyStatus = 'open' | 'reached' | 'closed';

export interface GroupBuyDto {
  id: string;
  title: string;
  description: string | null;
  productId: string;
  productName: string;
  categorySlug: string;
  imageUrl: string | null;
  unit: Unit;
  supplierId: string;
  supplierName: string;
  targetQuantity: string;
  collectedQuantity: string;
  progress: number;
  participantsCount: number;
  wholesalePrice: string;
  regularPrice: string;
  savingPerUnit: string;
  savingPercent: number;
  minShare: string;
  maxTotalQuantity: string;
  deadline: string;
  status: GroupBuyStatus;
  myQuantity: string | null;
  isDemo: boolean;
}

export interface GroupBuyParticipantDto {
  id: string;
  businessName: string;
  isMe: boolean;
  quantity: string;
  joinedAt: string;
  isDemo: boolean;
}

export interface GroupBuyDetailDto extends GroupBuyDto {
  participants: GroupBuyParticipantDto[];
  /** Quantity used for the estimate (query ?quantity, else own share, else min share). */
  estimateQuantity: string;
  estimatedSavingForYou: string;
}

const include = {
  product: { select: { name: true, imageUrl: true, category: { select: { slug: true } } } },
  supplier: { select: { companyName: true } },
  participants: { orderBy: { joinedAt: 'asc' } },
} satisfies Prisma.GroupBuyInclude;

type GroupBuyRow = Prisma.GroupBuyGetPayload<{ include: typeof include }>;

function statusOf(deadline: Date, collected: Decimal, target: Decimal, now: Date): GroupBuyStatus {
  if (deadline.getTime() <= now.getTime()) return 'closed';
  return collected.gte(target) ? 'reached' : 'open';
}

/** "Магазин «Ташкент-Сити»" → "Магазин «Та…»"; "Demo Shop" → "De…". */
export function maskBusinessName(name: string): string {
  const m = /^(.*?)«([^»]*)»(.*)$/.exec(name.trim());
  const short = (s: string) => (s.length <= 2 ? `${s}…` : `${s.slice(0, 2)}…`);
  if (m) return `${m[1]}«${short(m[2]!.trim())}»`.trim();
  return short(name.trim());
}

function toDto(g: GroupBuyRow, me: string, now: Date): GroupBuyDto {
  const target = D(g.targetQuantity);
  const collected = g.participants.reduce((s, p) => s.plus(D(p.quantity)), new Decimal(0));
  const regular = D(g.regularPrice);
  const wholesale = D(g.wholesalePrice);
  const saving = Decimal.max(regular.minus(wholesale), 0);
  const mine = g.participants.find((p) => p.userId === me);
  return {
    id: g.id,
    title: g.title,
    description: g.description,
    productId: g.productId,
    productName: productLabel(g.product.name),
    categorySlug: g.product.category.slug,
    imageUrl: g.product.imageUrl,
    unit: g.unit,
    supplierId: g.supplierId,
    supplierName: g.supplier.companyName,
    targetQuantity: qty(target),
    collectedQuantity: qty(collected),
    progress: target.gt(0) ? Math.min(1, collected.div(target).toNumber()) : 0,
    participantsCount: g.participants.length,
    wholesalePrice: money(wholesale),
    regularPrice: money(regular),
    savingPerUnit: money(saving),
    savingPercent: regular.gt(0) ? saving.div(regular).times(100).toDecimalPlaces(1).toNumber() : 0,
    minShare: qty(D(g.minShare)),
    maxTotalQuantity: qty(target.times(OVERFILL_FACTOR)),
    deadline: g.deadline.toISOString(),
    status: statusOf(g.deadline, collected, target, now),
    myQuantity: mine ? qty(D(mine.quantity)) : null,
    isDemo: g.isDemo,
  };
}

function toDetail(g: GroupBuyRow, me: string, now: Date, estimateFor?: number): GroupBuyDetailDto {
  const dto = toDto(g, me, now);
  const estimateQty =
    estimateFor != null && estimateFor > 0 ? D(estimateFor) : D(dto.myQuantity ?? dto.minShare);
  return {
    ...dto,
    participants: g.participants.map((p) => ({
      id: p.id,
      businessName: p.userId === me ? 'Вы' : maskBusinessName(p.businessName),
      isMe: p.userId === me,
      quantity: qty(D(p.quantity)),
      joinedAt: p.joinedAt.toISOString(),
      isDemo: p.isDemo,
    })),
    estimateQuantity: qty(estimateQty),
    estimatedSavingForYou: money(D(dto.savingPerUnit).times(estimateQty)),
  };
}

async function load(id: string): Promise<GroupBuyRow> {
  const g = await prisma.groupBuy.findUnique({ where: { id }, include });
  if (!g) throw notFound('Совместная закупка');
  return g;
}

export const groupBuyService = {
  async list(me: string, now = new Date()): Promise<GroupBuyDto[]> {
    const since = new Date(now.getTime() - RECENTLY_CLOSED_DAYS * 86_400_000);
    const rows = await prisma.groupBuy.findMany({
      where: { deadline: { gt: since } },
      include,
      orderBy: { deadline: 'asc' },
    });
    const order: Record<GroupBuyStatus, number> = { open: 0, reached: 1, closed: 2 };
    return rows
      .map((g) => toDto(g, me, now))
      .sort((a, b) => order[a.status] - order[b.status]);
  },

  async get(me: string, id: string, estimateFor?: number, now = new Date()): Promise<GroupBuyDetailDto> {
    return toDetail(await load(id), me, now, estimateFor);
  },

  async join(me: string, id: string, quantity: number, now = new Date()): Promise<GroupBuyDetailDto> {
    await prisma.$transaction(
      async (tx) => {
        const g = await tx.groupBuy.findUnique({ where: { id }, include: { participants: true } });
        if (!g) throw notFound('Совместная закупка');
        if (g.deadline.getTime() <= now.getTime()) throw badRequest('Сбор заявок по этой закупке завершён');

        const q = D(quantity);
        const minShare = D(g.minShare);
        if (q.lt(minShare)) throw badRequest(`Минимальная доля — ${qty(minShare)}`);
        if (q.gt(MAX_SHARE)) throw badRequest(`Максимальная доля — ${MAX_SHARE.toLocaleString('ru-RU')}`);

        const others = g.participants
          .filter((p) => p.userId !== me)
          .reduce((s, p) => s.plus(D(p.quantity)), new Decimal(0));
        const cap = D(g.targetQuantity).times(OVERFILL_FACTOR);
        if (others.plus(q).gt(cap)) {
          const left = Decimal.max(cap.minus(others), 0);
          throw new AppError(409, 'GROUP_BUY_FULL', `Можно добавить не более ${qty(left)} — объём закупки ограничен`);
        }

        const user = await tx.user.findUnique({ where: { id: me }, include: { business: true } });
        const businessName = user?.business?.name || user?.firstName || 'Магазин';

        const existing = g.participants.find((p) => p.userId === me);
        if (existing) {
          await tx.groupBuyParticipant.update({ where: { id: existing.id }, data: { quantity: q.toFixed(3), businessName } });
        } else {
          await tx.groupBuyParticipant.create({
            data: { groupBuyId: id, userId: me, businessName, quantity: q.toFixed(3), isDemo: false },
          });
        }
      },
      { isolationLevel: 'Serializable' },
    );
    return this.get(me, id, quantity, now);
  },

  async leave(me: string, id: string, now = new Date()): Promise<GroupBuyDetailDto> {
    const g = await load(id);
    if (g.deadline.getTime() <= now.getTime()) throw badRequest('Сбор заявок завершён — выйти уже нельзя');
    const removed = await prisma.groupBuyParticipant.deleteMany({ where: { groupBuyId: id, userId: me } });
    if (removed.count === 0) throw notFound('Ваше участие');
    return this.get(me, id, undefined, now);
  },
};
