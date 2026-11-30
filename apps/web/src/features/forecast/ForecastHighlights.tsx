import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProductIcon } from '../../components/ProductIcon';
import { Card, SectionTitle, Skeleton } from '../../components/ui';
import { useForecastList, type RiskLevel } from './api';
import { DemoForecastBadge, RiskBadges, TrendIcon, fq } from './ForecastParts';

const RANK: Record<RiskLevel, number> = { high: 2, medium: 1, low: 0 };

/** Home-page widget: top 3 products by shortage risk. Renders nothing on error or without forecasts. */
export function ForecastHighlights() {
  const q = useForecastList();
  if (q.isPending) {
    return (
      <section aria-label="Прогноз спроса" aria-busy="true">
        <SectionTitle>Прогноз спроса</SectionTitle>
        <Skeleton className="h-36" />
      </section>
    );
  }
  if (q.isError) return null;
  const top = [...q.data.items]
    .filter((r) => r.forecast7d != null)
    .sort((a, b) => RANK[b.shortageRisk] - RANK[a.shortageRisk] || (b.forecast7d ?? 0) - (a.forecast7d ?? 0))
    .slice(0, 3);
  if (top.length === 0) return null;

  return (
    <section aria-label="Прогноз спроса">
      <SectionTitle
        action={
          <Link to="/forecast" className="flex items-center text-sm font-medium text-primary">
            Все <ChevronRight className="size-4" aria-hidden />
          </Link>
        }
      >
        Прогноз спроса {q.data.isDemo && <DemoForecastBadge />}
      </SectionTitle>
      <Card className="divide-y divide-line">
        {top.map((r) => (
          <Link
            key={r.productId}
            to={`/forecast?product=${r.productId}`}
            className="flex items-center gap-3 p-3"
            aria-label={`Прогноз спроса: ${r.productName}`}
          >
            <ProductIcon category={r.categorySlug} imageUrl={r.imageUrl} size="sm" alt="" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <p className="truncate text-sm font-medium">{r.productName}</p>
                <TrendIcon trend={r.trend} className="size-3.5" />
              </div>
              <p className="tabular text-xs text-muted">7 дней: {fq(r.forecast7d, r)}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                <RiskBadges row={r} />
                {r.isDemo && !q.data.isDemo && <DemoForecastBadge />}
              </div>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
          </Link>
        ))}
      </Card>
    </section>
  );
}
