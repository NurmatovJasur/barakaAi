import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OfferDto, Paginated, ProductSummaryDto, Unit } from '@smp/shared';
import { request } from '../../services/api';

export interface PriceRuleDto {
  id: string;
  productId: string;
  productName: string;
  unit: Unit;
  imageUrl: string | null;
  supplierId: string | null;
  supplierName: string;
  targetPrice: string;
  active: boolean;
  lastChecked: string | null;
  createdAt: string;
  currentBestPrice: string | null;
  matchedNow: boolean;
  triggerCount: number;
}

export interface PriceTriggerDto {
  id: string;
  ruleId: string;
  productId: string;
  productName: string;
  supplierName: string;
  price: string;
  unit: Unit;
  targetPrice: string;
  triggeredAt: string;
}

export interface PriceCheckResultDto {
  checkedRules: number;
  newTriggers: Omit<PriceTriggerDto, 'id'>[];
}

export interface CreatePriceRuleInput {
  productId: string;
  supplierId: string | null;
  targetPrice: number;
}

export const MAX_TARGET_PRICE = 100_000_000;

export const priceRulesApi = {
  list: () => request<PriceRuleDto[]>('/price-rules'),
  create: (input: CreatePriceRuleInput) =>
    request<PriceRuleDto>('/price-rules', { method: 'POST', json: input }),
  update: (id: string, input: { active?: boolean; targetPrice?: number }) =>
    request<PriceRuleDto>(`/price-rules/${id}`, { method: 'PATCH', json: input }),
  remove: (id: string) => request<{ ok: true }>(`/price-rules/${id}`, { method: 'DELETE' }),
  check: () => request<PriceCheckResultDto>('/price-rules/check', { method: 'POST' }),
  triggers: () => request<PriceTriggerDto[]>('/price-rules/triggers'),
  products: () => request<Paginated<ProductSummaryDto>>('/products?pageSize=50'),
  offers: (productId: string) => request<OfferDto[]>(`/products/${productId}/offers`),
};

export const priceRuleKeys = {
  rules: ['price-rules'] as const,
  triggers: ['price-rules', 'triggers'] as const,
};

export const usePriceRules = () =>
  useQuery({ queryKey: priceRuleKeys.rules, queryFn: priceRulesApi.list });
export const usePriceTriggers = () =>
  useQuery({ queryKey: priceRuleKeys.triggers, queryFn: priceRulesApi.triggers });
export const useRuleProducts = () =>
  useQuery({
    queryKey: ['price-rules', 'products'],
    queryFn: priceRulesApi.products,
    staleTime: 5 * 60_000,
  });
export const useProductOffers = (productId: string | null) =>
  useQuery({
    queryKey: ['price-rules', 'offers', productId],
    queryFn: () => priceRulesApi.offers(productId!),
    enabled: !!productId,
  });

export function usePriceRuleMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: priceRuleKeys.rules });
  return {
    create: useMutation({ mutationFn: priceRulesApi.create, onSuccess: invalidate }),
    update: useMutation({
      mutationFn: ({ id, ...input }: { id: string; active?: boolean; targetPrice?: number }) =>
        priceRulesApi.update(id, input),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: priceRulesApi.remove, onSuccess: invalidate }),
    check: useMutation({ mutationFn: priceRulesApi.check, onSuccess: invalidate }),
  };
}

/** Parses a user-typed price ("12 300", "12300,5"); returns an error message or the number. */
export function parseTargetPrice(raw: string): { value: number | null; error: string | null } {
  const s = raw.replace(/\s/g, '').replace(',', '.');
  if (!s) return { value: null, error: 'Укажите целевую цену' };
  const n = Number(s);
  if (!Number.isFinite(n)) return { value: null, error: 'Введите число' };
  if (n <= 0) return { value: null, error: 'Цена должна быть больше нуля' };
  if (n > MAX_TARGET_PRICE) return { value: null, error: 'Не больше 100 000 000 сум' };
  return { value: n, error: null };
}

/** Default target for a new rule: 5% below the current minimum price. */
export const defaultTarget = (minPrice: string | number | null | undefined) =>
  minPrice == null || Number(minPrice) <= 0
    ? ''
    : String(Math.max(1, Math.floor(Number(minPrice) * 0.95)));
