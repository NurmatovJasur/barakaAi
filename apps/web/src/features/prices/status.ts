import type { OfferDto } from '@smp/shared';

export type BoardStatus = { tone: 'success' | 'warning' | 'danger'; label: string };

/** Single display status for an offer on the price board (most severe wins). */
export function boardStatus(
  o: Pick<OfferDto, 'availabilityStatus' | 'availableQuantity' | 'dataQualityStatus' | 'expiresAt' | 'freshness'>,
  now: Date = new Date(),
): BoardStatus {
  if (o.availabilityStatus === 'OUT_OF_STOCK' || Number(o.availableQuantity) <= 0)
    return { tone: 'danger', label: 'Нет в наличии' };
  if (o.dataQualityStatus === 'EXPIRED' || (o.expiresAt !== null && new Date(o.expiresAt) <= now))
    return { tone: 'danger', label: 'Истекло' };
  if (o.dataQualityStatus === 'INVALID') return { tone: 'danger', label: 'Ошибка данных' };
  if (o.freshness === 'STALE') return { tone: 'warning', label: 'Устарело' };
  if (o.freshness === 'ATTENTION') return { tone: 'warning', label: 'Проверьте' };
  return { tone: 'success', label: 'Актуально' };
}
