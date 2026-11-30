import type { OfferDto } from '@smp/shared';

/**
 * Display-only pre-check of an offer for a needed quantity. The optimizer on the server is the
 * source of truth; this only explains to the user why an offer looks unusable.
 */
export interface OfferStatus {
  /** Offer can't be used at all */
  blocked: string | null;
  /** Usable, but cannot cover the need alone */
  partial: string | null;
}

export function offerStatus(o: OfferDto, qty: number, district: string | null | undefined): OfferStatus {
  let blocked: string | null = null;
  if (o.availabilityStatus === 'OUT_OF_STOCK' || Number(o.availableQuantity) <= 0) blocked = 'Нет в наличии';
  else if (o.dataQualityStatus === 'EXPIRED' || (o.expiresAt && new Date(o.expiresAt) <= new Date())) blocked = 'Предложение истекло';
  else if (o.dataQualityStatus === 'INVALID') blocked = 'Ошибка в данных';
  else if (o.freshness === 'STALE') blocked = 'Цена устарела';
  else if (district && !o.deliveryZones.includes('ALL') && !o.deliveryZones.includes(district)) blocked = 'Нет доставки в район';

  let partial: string | null = null;
  if (!blocked) {
    if (Number(o.minOrderQuantity) > qty) partial = 'Мин. заказ больше нужного';
    else if (Number(o.availableQuantity) < qty) partial = 'Хватит только частично';
  }
  return { blocked, partial };
}
