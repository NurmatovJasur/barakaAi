import { Info, LineChart as LineChartIcon } from 'lucide-react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ProductIcon } from '../../components/ProductIcon';
import { Card, EmptyState, ErrorState, Skeleton, Stat } from '../../components/ui';
import { date, quantity, shortDate } from '../../utils/format';
import { useForecastDetail, type ForecastDetail as Detail } from './api';
import { AddRecommendedButton, DemoForecastBadge, RiskBadges, TrendIcon, fq, trendLabel } from './ForecastParts';

const tooltipStyle = { background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: 8, fontSize: 12 };

/** Detail panel: chart "Факт vs Прогноз", confidence, rule-based recommendation. */
export function ForecastDetail({ productId }: { productId: string }) {
  const q = useForecastDetail(productId);
  if (q.isPending) {
    return (
      <Card className="space-y-3 p-4" aria-busy="true" aria-label="Загрузка прогноза">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-52" />
        <Skeleton className="h-16" />
      </Card>
    );
  }
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>;
  return <DetailBody d={q.data} />;
}

function DetailBody({ d }: { d: Detail }) {
  return (
    <Card className="p-4" aria-label={`Прогноз спроса: ${d.productName}`}>
      <div className="flex items-start gap-3">
        <ProductIcon category={d.categorySlug} imageUrl={d.imageUrl} alt={d.productName} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="text-base font-semibold">{d.productName}</h2>
            {d.isDemo && <DemoForecastBadge />}
          </div>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
            <TrendIcon trend={d.trend} className="size-3.5" /> {trendLabel(d.trend)}
            {d.lastPurchaseAt && <> · последняя закупка {date(d.lastPurchaseAt)}</>}
          </p>
        </div>
      </div>
      {d.demoReason && <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">{d.demoReason}</p>}

      {d.history.length === 0 ? (
        <EmptyState icon={<LineChartIcon className="size-6" />} title="Нет данных для прогноза" text={d.explanation ?? undefined} />
      ) : (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Stat label="7 дней" value={fq(d.forecast7d, d)} />
            <Stat label="30 дней" value={fq(d.forecast30d, d)} />
            <Stat label="Среднее/нед" value={quantity(d.avgWeekly, d.unit)} />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <RiskBadges row={d} />
          </div>

          <h3 className="mt-4 text-sm font-semibold">Факт vs Прогноз</h3>
          <ForecastChart d={d} />
          {d.confidence && (
            <p className="mt-1 text-xs text-muted">
              Точность на истории: ~{Math.max(0, Math.round(100 - d.confidence.mape))}% (точность {d.confidence.label}, проверка на последних
              3 неделях)
            </p>
          )}
          {d.explanation && <p className="mt-2 text-xs text-muted">{d.explanation}</p>}

          <div className="mt-3 rounded-lg bg-primary-soft p-3 text-sm text-ink">
            <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
              <Info className="size-3.5" aria-hidden /> Рекомендация
            </p>
            {d.recommendation}
          </div>
          <AddRecommendedButton row={d} size="md" className="mt-3 w-full" />
          <p className="mt-3 text-[11px] text-muted">{d.method}</p>
        </>
      )}
    </Card>
  );
}

function ForecastChart({ d }: { d: Detail }) {
  type Row = { week: string; fact?: number; forecast?: number };
  const rows: Row[] = d.history.map((p) => ({ week: p.weekStart, fact: p.quantity }));
  if (d.forecast.length > 0 && rows.length > 0) {
    // Start the dashed forecast line at the last actual week so the two series connect.
    rows[rows.length - 1].forecast = rows[rows.length - 1].fact;
    for (const p of d.forecast) rows.push({ week: p.weekStart, forecast: p.quantity });
  }
  const fmt = (v: number) => quantity(v, d.unit);
  return (
    <div className="mt-2 h-56" role="img" aria-label={`График: фактические закупки по неделям и прогноз, ${d.productName}`}>
      <ResponsiveContainer>
        <ComposedChart data={rows}>
          <CartesianGrid vertical={false} stroke="var(--c-border)" />
          <XAxis dataKey="week" tickFormatter={shortDate} tickLine={false} axisLine={false} fontSize={11} minTickGap={20} stroke="var(--c-muted)" />
          <YAxis tickLine={false} axisLine={false} fontSize={11} width={40} stroke="var(--c-muted)" />
          <Tooltip
            labelFormatter={(w: string) => `Неделя с ${shortDate(w)}`}
            formatter={(v: number, name: string) => [fmt(v), name]}
            contentStyle={tooltipStyle}
          />
          <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="fact" name="Факт" fill="#1e3a8a" radius={[3, 3, 0, 0]} maxBarSize={22} />
          <Line
            dataKey="forecast"
            name="Прогноз"
            stroke="#b45309"
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={{ r: 2.5 }}
            connectNulls={false}
            type="linear"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
