import type { CategorySlug, Unit } from '@smp/shared';
import { request } from '../../services/api';
import { plural } from '../../utils/format';

export type GroupBuyStatus = 'open' | 'reached' | 'closed';

export interface GroupBuy {
  id: string;
  title: string;
  description: string | null;
  productId: string;
  productName: string;
  categorySlug: CategorySlug;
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

export interface GroupBuyParticipant {
  id: string;
  businessName: string;
  isMe: boolean;
  quantity: string;
  joinedAt: string;
  isDemo: boolean;
}

export interface GroupBuyDetail extends GroupBuy {
  participants: GroupBuyParticipant[];
  estimateQuantity: string;
  estimatedSavingForYou: string;
}

export const groupBuyKeys = {
  all: ['group-buys'] as const,
  list: () => ['group-buys', 'list'] as const,
  detail: (id: string) => ['group-buys', 'detail', id] as const,
};

export const groupBuyApi = {
  list: () => request<GroupBuy[]>('/group-buys'),
  get: (id: string) => request<GroupBuyDetail>(`/group-buys/${id}`),
  join: (id: string, quantity: number) =>
    request<GroupBuyDetail>(`/group-buys/${id}/join`, { method: 'POST', json: { quantity } }),
  leave: (id: string) => request<GroupBuyDetail>(`/group-buys/${id}/join`, { method: 'DELETE' }),
};

/** "осталось 3 дня" / "осталось 5 ч" / "завершена". */
export function timeLeft(deadlineIso: string, now = Date.now()): string {
  const ms = new Date(deadlineIso).getTime() - now;
  if (ms <= 0) return 'сбор завершён';
  const h = Math.floor(ms / 3_600_000);
  if (h < 1) return 'осталось меньше часа';
  if (h < 24) return `осталось ${h} ч`;
  const d = Math.floor(h / 24);
  return `${d % 10 === 1 && d % 100 !== 11 ? 'остался' : 'осталось'} ${d} ${plural(d, ['день', 'дня', 'дней'])}`;
}

export const STATUS_LABEL: Record<GroupBuyStatus, { label: string; tone: 'primary' | 'success' | 'neutral' }> = {
  open: { label: 'Идёт сбор', tone: 'primary' },
  reached: { label: 'Объём набран', tone: 'success' },
  closed: { label: 'Завершена', tone: 'neutral' },
};

export const NO_PAYMENT_NOTE =
  'Это предварительная заявка: оплаты и юридически подтверждённого заказа нет. Поставщик свяжется после набора объёма.';
