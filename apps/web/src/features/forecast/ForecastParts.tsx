import { ArrowDownRight, ArrowRight, ArrowUpRight, ShoppingCart } from 'lucide-react';
import { Badge, Button } from '../../components/ui';
import { useBasketMutations } from '../../hooks/useBasket';
import { quantity, unitLabel } from '../../utils/format';
import type { ForecastRow, RiskLevel, Trend } from './api';

const TREND: Record<Trend, { label: string; cls: string; Icon: typeof ArrowRight }> = {
  up: { label: 'Спрос растёт', cls: 'text-danger', Icon: ArrowUpRight },
  down: { label: 'Спрос снижается', cls: 'text-success', Icon: ArrowDownRight },
  flat: { label: 'Спрос стабилен', cls: 'text-muted', Icon: ArrowRight },
};

export function TrendIcon({ trend, className = 'size-4' }: { trend: Trend; className?: string }) {
  const t = TREND[trend];
  return (
    <span className={t.cls} title={t.label}>
      <t.Icon className={className} aria-hidden />
      <span className="sr-only">{t.label}</span>
    </span>
  );
}

export const trendLabel = (t: Trend) => TREND[t].label;

const RISK_TEXT: Record<Exclude<RiskLevel, 'low'>, string> = { high: 'высокий', medium: 'средний' };

export function RiskBadges({ row }: { row: Pick<ForecastRow, 'shortageRisk' | 'overstockRisk'> }) {
  return (
    <>
      {row.shortageRisk !== 'low' && (
        <Badge tone={row.shortageRisk === 'high' ? 'danger' : 'warning'}>Риск нехватки: {RISK_TEXT[row.shortageRisk]}</Badge>
      )}
      {row.overstockRisk !== 'low' && (
        <Badge tone={row.overstockRisk === 'high' ? 'primary' : 'neutral'}>Риск излишков: {RISK_TEXT[row.overstockRisk]}</Badge>
      )}
    </>
  );
}

export function DemoForecastBadge() {
  return (
    <Badge tone="warning" className="tracking-wide">
      DEMO FORECAST
    </Badge>
  );
}

/** Forecast quantity with unit, "—" when there is no forecast. */
export const fq = (v: number | null, row: Pick<ForecastRow, 'unit'>) => (v == null ? '—' : quantity(v, row.unit));

const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });

/** Adds the recommended weekly quantity to the basket. Rendered only when a recommendation exists. */
export function AddRecommendedButton({ row, size = 'sm', className }: { row: ForecastRow; size?: 'sm' | 'md'; className?: string }) {
  const { add } = useBasketMutations();
  if (row.recommendedQty == null) return null;
  const text = `Добавить ${nf.format(row.recommendedQty)} ${unitLabel(row.unit)} в корзину`;
  return (
    <Button
      size={size}
      variant="secondary"
      className={className}
      loading={add.isPending}
      aria-label={`${text}: ${row.productName}`}
      onClick={(e) => {
        e.stopPropagation();
        add.mutate({ productId: row.productId, quantity: row.recommendedQty!, unit: row.unit, name: row.productName });
      }}
    >
      <ShoppingCart className="size-4" aria-hidden />
      {text}
    </Button>
  );
}
