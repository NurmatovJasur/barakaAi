import clsx from 'clsx';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCheck,
  Clock,
  Trophy,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PriceAlertDto } from '@smp/shared';
import { useAlerts, useSeenAlerts } from '../../hooks/useAlerts';
import {
  Badge,
  Button,
  Card,
  DemoBadge,
  EmptyState,
  ErrorState,
  ListSkeleton,
  Segmented,
} from '../../components/ui';
import { percent, pricePerUnit, relativeTime } from '../../utils/format';
import { PriceRulesPanel } from '../priceRules/PriceRulesPanel';

type Filter = 'mine' | 'all' | 'up' | 'down';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'mine', label: 'Мои товары' },
  { value: 'all', label: 'Все' },
  { value: 'up', label: 'Подорожание' },
  { value: 'down', label: 'Подешевление' },
];

const THRESHOLDS = [3, 5, 10];

function AlertIcon({ a }: { a: PriceAlertDto }) {
  const cls = 'flex size-9 shrink-0 items-center justify-center rounded-full';
  if (a.kind === 'PRICE_UP') {
    return (
      <div className={clsx(cls, 'bg-danger-soft text-danger')}>
        <ArrowUpRight className="size-5" />
      </div>
    );
  }
  if (a.kind === 'PRICE_DOWN') {
    return (
      <div className={clsx(cls, 'bg-success-soft text-success')}>
        {a.isBestPrice ? <Trophy className="size-4" /> : <ArrowDownRight className="size-5" />}
      </div>
    );
  }
  if (a.kind === 'STALE_PRICE') {
    return (
      <div className={clsx(cls, 'bg-warning-soft text-warning')}>
        <Clock className="size-4" />
      </div>
    );
  }
  return (
    <div className={clsx(cls, 'bg-surface-2 text-muted')}>
      <AlertTriangle className="size-4" />
    </div>
  );
}

type Tab = 'feed' | 'rules';

const TABS: { value: Tab; label: string }[] = [
  { value: 'feed', label: 'Изменения цен' },
  { value: 'rules', label: 'Мои ценовые уведомления' },
];

export function AlertsPage() {
  const [tab, setTab] = useState<Tab>('feed');
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Уведомления о ценах</h1>
        <DemoBadge />
      </div>
      <Segmented value={tab} onChange={setTab} options={TABS} className="mb-3" />
      {tab === 'feed' ? <ComputedAlerts /> : <PriceRulesPanel />}
    </div>
  );
}

function ComputedAlerts() {
  const [filter, setFilter] = useState<Filter>('mine');
  const [min, setMin] = useState(5);
  const q = useAlerts(min);
  const { seen, markSeen } = useSeenAlerts();

  const items = useMemo(() => {
    const all = q.data?.items ?? [];
    if (filter === 'mine') return all.filter((a) => a.relevant);
    if (filter === 'up') return all.filter((a) => a.kind === 'PRICE_UP');
    if (filter === 'down') return all.filter((a) => a.kind === 'PRICE_DOWN');
    return all;
  }, [q.data, filter]);
  const unread = items.filter((a) => !seen.includes(a.id));

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Segmented value={filter} onChange={setFilter} options={FILTERS} className="sm:flex-1" />
        <label className="flex items-center gap-2 text-xs text-muted">
          Порог
          <select
            aria-label="Порог изменения цены"
            value={min}
            onChange={(e) => setMin(Number(e.target.value))}
            className="rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-ink"
          >
            {THRESHOLDS.map((t) => (
              <option key={t} value={t}>
                от {t}%
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <p className="text-xs text-muted">
          {q.data
            ? `За ${q.data.periodDays} дней · найдено ${items.length}, новых ${unread.length}`
            : ' '}
        </p>
        <Button
          variant="ghost"
          size="sm"
          disabled={unread.length === 0}
          onClick={() => markSeen(unread.map((a) => a.id))}
        >
          <CheckCheck className="size-4" /> Прочитать все
        </Button>
      </div>

      <div className="mt-2">
        {q.isPending ? (
          <ListSkeleton rows={5} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            title={filter === 'mine' ? 'По вашим товарам изменений нет' : 'Изменений нет'}
            text={
              filter === 'mine'
                ? 'Здесь появятся изменения цен на товары из вашей корзины и прошлых закупок.'
                : `За неделю цены не менялись больше чем на ${min}%.`
            }
          />
        ) : (
          <ul className="space-y-2">
            {items.map((a) => {
              const isNew = !seen.includes(a.id);
              return (
                <li key={a.id}>
                  <Card className={clsx('flex gap-3 p-3', isNew && 'border-primary/40')}>
                    <AlertIcon a={a} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to={`/products/${a.productId}`}
                          onClick={() => markSeen([a.id])}
                          className="font-medium hover:underline"
                        >
                          {a.productName}
                        </Link>
                        <span className="text-xs text-muted">· {a.supplierName}</span>
                        {isNew && <Badge tone="primary">Новое</Badge>}
                        {a.isBestPrice && <Badge tone="success">Лучшая цена</Badge>}
                        {a.relevant && <Badge>Ваш товар</Badge>}
                      </div>
                      <p className="mt-0.5 text-sm text-muted">{a.message}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs">
                        <span className="tabular font-medium">
                          {pricePerUnit(a.currentPrice, a.unit)}
                        </span>
                        {a.changePercent != null && (
                          <span
                            className={clsx(
                              'tabular font-semibold',
                              a.changePercent > 0 ? 'text-danger' : 'text-success',
                            )}
                          >
                            {percent(a.changePercent)}
                          </span>
                        )}
                        <span className="text-muted">{relativeTime(a.at)}</span>
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {q.data && <p className="mt-3 text-[11px] text-muted">{q.data.disclaimer}</p>}
    </div>
  );
}
