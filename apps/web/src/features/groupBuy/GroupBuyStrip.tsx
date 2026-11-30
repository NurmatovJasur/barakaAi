import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, DemoBadge, Skeleton } from '../../components/ui';
import { ProductIcon } from '../../components/ProductIcon';
import { pricePerUnit } from '../../utils/format';
import { groupBuyApi, groupBuyKeys, timeLeft } from './api';
import { GroupBuyProgress } from './GroupBuyParts';

/** Compact horizontal list of open group buys for the home page. Renders nothing if there are none. */
export function GroupBuyStrip({ limit = 6 }: { limit?: number }) {
  const q = useQuery({ queryKey: groupBuyKeys.list(), queryFn: groupBuyApi.list });
  const items = (q.data ?? []).filter((g) => g.status !== 'closed').slice(0, limit);

  if (q.isError || (q.isSuccess && items.length === 0)) return null;

  return (
    <section aria-labelledby="gb-strip-title" className="mt-5">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 id="gb-strip-title" className="text-[13px] font-semibold uppercase tracking-wide text-muted">
          Совместные закупки
        </h2>
        <Link to="/group-buying" className="inline-flex items-center text-sm font-medium text-primary">
          Все <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {q.isPending
          ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-40 w-64 shrink-0 rounded-xl" />)
          : items.map((g) => (
              <Link
                key={g.id}
                to={`/group-buying/${g.id}`}
                className="flex w-64 shrink-0 snap-start flex-col gap-2 rounded-xl border border-line bg-surface p-3 transition hover:shadow-md"
                aria-label={`${g.productName}: ${pricePerUnit(g.wholesalePrice, g.unit)}, ${timeLeft(g.deadline)}`}
              >
                <div className="flex items-center gap-2">
                  <ProductIcon category={g.categorySlug} imageUrl={g.imageUrl} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{g.productName}</p>
                    <p className="truncate text-xs text-muted">{g.supplierName}</p>
                  </div>
                  {g.isDemo && <DemoBadge />}
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="tabular font-bold">{pricePerUnit(g.wholesalePrice, g.unit)}</span>
                  {g.savingPercent > 0 && (
                    <Badge tone="success">−{g.savingPercent.toString().replace('.', ',')}%</Badge>
                  )}
                </div>
                <GroupBuyProgress g={g} compact />
                <div className="flex justify-between text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3" aria-hidden /> {g.participantsCount}
                  </span>
                  <span>{timeLeft(g.deadline)}</span>
                </div>
              </Link>
            ))}
      </div>
    </section>
  );
}
