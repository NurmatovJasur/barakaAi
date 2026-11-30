import type { CategorySlug, OfferDto, Unit, VerificationStatus } from '@smp/shared';
import { request } from '../../services/api';

export type PriceSort = 'price_asc' | 'price_desc' | 'updated' | 'name';

export interface PriceBoardQuery {
  search?: string;
  category?: CategorySlug;
  supplierId?: string;
  inStock?: boolean;
  maxMoq?: number;
  sort?: PriceSort;
  page?: number;
  pageSize?: number;
}

/** Mirrors PriceBoardRowDto in apps/api/src/modules/prices/prices.service.ts */
export interface PriceBoardRow extends OfferDto {
  productImageUrl: string | null;
  categorySlug: CategorySlug;
  categoryName: string;
  productMinPrice: string | null;
  isCheapest: boolean;
}

export interface PriceBoard {
  items: PriceBoardRow[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  lastUpdated: string | null;
  isDemo: boolean;
}

/** Mirrors SupplierCompareRowDto in apps/api/src/modules/prices/prices.service.ts */
export interface SupplierCompareRow {
  id: string;
  companyName: string;
  district: string;
  deliveryZones: string[];
  rating: string | null;
  reviewCount: number;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  offerCount: number;
  categories: string[];
  minOrderMin: string | null;
  minOrderMax: string | null;
  deliveryCost: string | null;
  deliveryDays: number | null;
  paymentTerms: string | null;
  cheapestCount: number;
}

/** Price the user saved themselves (Photo module) — not a supplier offer. */
export interface PriceObservation {
  id: string;
  productId: string | null;
  productName: string;
  price: string;
  unit: Unit;
  currency: string;
  source: string | null;
  note: string | null;
  observedAt: string;
  /** DEMO market price tag: shared by all users, read-only. */
  isDemo?: boolean;
}

const qs = (params: Record<string, string | number | boolean | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '' && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const pricesApi = {
  board: (q: PriceBoardQuery) => request<PriceBoard>(`/prices${qs({ ...q })}`),
  suppliersSummary: () => request<SupplierCompareRow[]>('/prices/suppliers-summary'),
  observations: () => request<PriceObservation[]>('/photo-price/observations'),
};
