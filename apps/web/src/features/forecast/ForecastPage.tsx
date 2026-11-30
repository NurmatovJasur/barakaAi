import clsx from 'clsx';
import { LineChart } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ProductIcon } from '../../components/ProductIcon';
import { Card, EmptyState, ErrorState, ListSkeleton } from '../../components/ui';
import { useForecastList, type ForecastRow } from './api';
import { ForecastDetail } from './ForecastDetail';
import { AddRecommendedButton, DemoForecastBadge, RiskBadges, TrendIcon, fq } from './ForecastParts';

export function ForecastPage() {
  const q = useForecastList();
  const [params, setParams] = useSearchParams();
  const detailRef = useRef<HTMLDivElement>(null);
  const items = q.data?.items ?? [];
  const selectedId = params.get('product') ?? items[0]?.productId ?? null;

  const select = (id: string) => {
    setParams((p) => {
      p.set('product', id);
      return p;
    }, { replace: true });
  };

  // On narrow screens the panel sits under the list — bring it into view after an explicit selection.
  const explicit = params.get('product');
  useEffect(() => {
    if (explicit && window.matchMedia('(max-width: 1023px)').matches) {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [explicit]);

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">Прогноз спроса</h1>
        {q.data?.isDemo && <DemoForecastBadge />}
      </div>
      <p className="mb-3 text-sm text-muted">
        Прогноз строится по вашим прошлым закупкам простой статистической моделью (экспоненциальное сглаживание). Это не прогноз рынка.
      </p>
      {q.data?.demoReason && <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">{q.data.demoReason}</p>}

      {q.isPending ? (
        <ListSkeleton rows={5} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<LineChart className="size-6" />}
            title="Пока нет данных для прогноза"
            text="Прогноз появится после первых закупок через BarakaAI: нужна история минимум за 6 недель."
            action={
              <Link to="/catalog" className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white">
                Перейти в каталог
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start">
          <ul className="space-y-2" aria-label="Товары с прогнозом">
            {items.map((row) => (
              <li key={row.productId}>
                <ForecastRowCard row={row} selected={row.productId === selectedId} onSelect={() => select(row.productId)} />
              </li>
            ))}
          </ul>
          <div ref={detailRef} className="scroll-mt-4 lg:sticky lg:top-4">
            {selectedId && <ForecastDetail productId={selectedId} />}
          </div>
        </div>
      )}
    </div>
  );
}

function ForecastRowCard({ row, selected, onSelect }: { row: ForecastRow; selected: boolean; onSelect: () => void }) {
  return (
    <Card className={clsx('p-3 transition', selected && 'border-primary ring-1 ring-primary')}>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`Показать прогноз: ${row.productName}`}
        className="flex w-full items-start gap-3 text-left"
      >
        <ProductIcon category={row.categorySlug} imageUrl={row.imageUrl} alt="" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate font-medium">{row.productName}</p>
            <TrendIcon trend={row.trend} />
          </div>
          <dl className="tabular mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
            <div className="flex gap-1">
              <dt>7 дней:</dt>
              <dd className="font-semibold text-ink">{fq(row.forecast7d, row)}</dd>
            </div>
            <div className="flex gap-1">
              <dt>30 дней:</dt>
              <dd className="font-semibold text-ink">{fq(row.forecast30d, row)}</dd>
            </div>
          </dl>
          <div className="mt-1.5 flex flex-wrap gap-1">
            <RiskBadges row={row} />
            {row.isDemo && <DemoForecastBadge />}
            {!row.dataSufficient && <span className="text-[11px] text-muted">мало истории</span>}
          </div>
        </div>
      </button>
      <AddRecommendedButton row={row} className="mt-2 w-full sm:w-auto" />
    </Card>
  );
}
