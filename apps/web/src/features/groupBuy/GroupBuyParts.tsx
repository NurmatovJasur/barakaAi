import clsx from 'clsx';
import { Clock, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Card, DemoBadge, Skeleton } from '../../components/ui';
import { ProductIcon } from '../../components/ProductIcon';
import { plural, pricePerUnit, quantity } from '../../utils/format';
import { STATUS_LABEL, timeLeft, type GroupBuy } from './api';

export function StatusBadge({ g }: { g: Pick<GroupBuy, 'status'> }) {
  const s = STATUS_LABEL[g.status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function GroupBuyProgress({ g, compact }: { g: GroupBuy; compact?: boolean }) {
  const pct = Math.round(g.progress * 100);
  return (
    <div>
      <div
        role="progressbar"
        aria-label={`Собрано ${quantity(g.collectedQuantity, g.unit)} из ${quantity(g.targetQuantity, g.unit)}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className={clsx('overflow-hidden rounded-full bg-surface-2', compact ? 'h-1.5' : 'h-2.5')}
      >
        <div
          className={clsx('h-full rounded-full transition-all', g.status === 'reached' ? 'bg-success' : 'bg-primary')}
          style={{ width: `${Math.max(2, pct)}%` }}
        />
      </div>
      <div className="tabular mt-1 flex justify-between text-xs text-muted">
        <span>
          <span className="font-semibold text-ink">{quantity(g.collectedQuantity, g.unit)}</span> из{' '}
          {quantity(g.targetQuantity, g.unit)}
        </span>
        <span>{pct}%</span>
      </div>
    </div>
  );
}

export function PriceCompare({ g, size = 'md' }: { g: GroupBuy; size?: 'md' | 'lg' }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={clsx('tabular font-bold text-ink', size === 'lg' ? 'text-2xl' : 'text-lg')}>
        {pricePerUnit(g.wholesalePrice, g.unit)}
      </span>
      <span className="tabular text-sm text-muted line-through" aria-label={`Обычная цена ${pricePerUnit(g.regularPrice, g.unit)}`}>
        {pricePerUnit(g.regularPrice, g.unit)}
      </span>
      {g.savingPercent > 0 && <Badge tone="success">−{g.savingPercent.toString().replace('.', ',')}%</Badge>}
    </div>
  );
}

export function GroupBuyCard({ g }: { g: GroupBuy }) {
  const closed = g.status === 'closed';
  return (
    <Card className={clsx('flex flex-col overflow-hidden transition hover:shadow-md', closed && 'opacity-75')}>
      <Link to={`/group-buying/${g.id}`} className="flex gap-3 p-3" aria-label={`${g.title}, подробнее`}>
        <ProductIcon category={g.categorySlug} imageUrl={g.imageUrl} size="lg" alt="" />
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1">
            <StatusBadge g={g} />
            {g.isDemo && <DemoBadge />}
            {g.myQuantity && <Badge tone="primary">Вы участвуете</Badge>}
          </div>
          <h3 className="line-clamp-2 font-semibold leading-snug">{g.productName}</h3>
          <p className="truncate text-xs text-muted">Поставщик: {g.supplierName}</p>
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-3 px-3 pb-3">
        <div>
          <p className="text-[11px] text-muted">Оптовая цена при наборе объёма</p>
          <PriceCompare g={g} />
        </div>
        <GroupBuyProgress g={g} />
        <div className="flex items-center justify-between text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" aria-hidden />
            {g.participantsCount} {plural(g.participantsCount, ['участник', 'участника', 'участников'])}
          </span>
          <span className={clsx('inline-flex items-center gap-1', !closed && 'font-medium text-warning')}>
            <Clock className="size-3.5" aria-hidden />
            {timeLeft(g.deadline)}
          </span>
        </div>
        <Link
          to={`/group-buying/${g.id}`}
          className={clsx(
            'mt-auto inline-flex h-10 w-full items-center justify-center rounded-lg text-sm font-medium transition active:scale-[0.98]',
            closed || g.myQuantity ? 'border border-line bg-surface text-ink' : 'bg-primary text-white',
          )}
        >
          {closed ? 'Подробнее' : g.myQuantity ? 'Изменить долю' : 'Участвовать'}
        </Link>
      </div>
    </Card>
  );
}

export function GroupBuyCardSkeleton() {
  return (
    <Card className="space-y-3 p-3">
      <div className="flex gap-3">
        <Skeleton className="size-20 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3.5 w-1/3" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <Skeleton className="h-6 w-3/4" />
      <Skeleton className="h-2.5 w-full" />
      <Skeleton className="h-10 w-full" />
    </Card>
  );
}
