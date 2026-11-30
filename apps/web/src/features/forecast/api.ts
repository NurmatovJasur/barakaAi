import { useQuery } from '@tanstack/react-query';
import type { CategorySlug, Unit } from '@smp/shared';
import { request } from '../../services/api';

// Mirrors apps/api/src/modules/forecast/forecast.service.ts DTOs.
export type Trend = 'up' | 'down' | 'flat';
export type RiskLevel = 'high' | 'medium' | 'low';

export interface WeeklyPoint {
  weekStart: string;
  quantity: number;
}

export interface ForecastRow {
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

export interface ForecastList {
  items: ForecastRow[];
  isDemo: boolean;
  demoReason: string | null;
  generatedAt: string;
}

export interface ForecastDetail extends ForecastRow {
  history: WeeklyPoint[];
  forecast: WeeklyPoint[];
  confidence: { mape: number; label: string } | null;
  recommendation: string;
  demoReason: string | null;
  explanation: string | null;
  method: string;
}

export const forecastApi = {
  list: () => request<ForecastList>('/forecast'),
  detail: (productId: string) => request<ForecastDetail>(`/forecast/${productId}`),
};

export const useForecastList = () => useQuery({ queryKey: ['forecast'], queryFn: forecastApi.list, staleTime: 60_000 });

export const useForecastDetail = (productId: string | null) =>
  useQuery({
    queryKey: ['forecast', productId],
    queryFn: () => forecastApi.detail(productId!),
    enabled: Boolean(productId),
    staleTime: 60_000,
  });
