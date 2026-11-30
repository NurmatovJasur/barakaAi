import { useQueries, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Info, Sparkles, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BasketItemDto, OfferDto } from '@smp/shared';
import { api } from '../../services/api';
import { useBasket } from '../../hooks/useBasket';
import { useOptimize } from '../../hooks/useOptimize';
import { useMainButton } from '../../hooks/useTelegramButtons';
import { useAuth } from '../../stores/auth';
import { offerStatus } from '../../lib/offerStatus';
import { FlowSteps } from '../../components/FlowSteps';
import { Badge, Button, Card, DemoBadge, EmptyState, ErrorState, SectionTitle, Skeleton, VerificationBadge } from '../../components/ui';
import { pricePerUnit, quantity, relativeTime, uzs } from '../../utils/format';

interface Row {
  item: BasketItemDto;
  offers: OfferDto[];
  /** Cheapest offer that is not blocked */
  bestOfferId: string | null;
}

interface SupplierSummary {
  id: string;
  name: string;
  deliveryCost: number;
  deliveryDays: number;
  covered: number;
  /** Products + delivery if this supplier alone covers the whole basket */
  soloTotal: number | null;
}

function buildSummaries(rows: Row[], district: string | null | undefined): SupplierSummary[] {
  const map = new Map<string, SupplierSummary & { productsCost: number }>();
  for (const r of rows) {
    for (const o of r.offers) {
      const s = map.get(o.supplierId) ?? {
        id: o.supplierId,
        name: o.supplierName,
        deliveryCost: 0,
        deliveryDays: 0,
        covered: 0,
        soloTotal: null,
        productsCost: 0,
      };
      const st = offerStatus(o, Number(r.item.quantity), district);
      if (!st.blocked) {
        s.deliveryCost = Math.max(s.deliveryCost, Number(o.deliveryCost));
        s.deliveryDays = Math.max(s.deliveryDays, o.estimatedDeliveryDays);
        if (!st.partial) {
          s.covered += 1;
          s.productsCost += Number(o.price) * Number(r.item.quantity);
        }
      }
      map.set(o.supplierId, s);
    }
  }
  return [...map.values()]
    .map(({ productsCost, ...s }) => ({ ...s, soloTotal: s.covered === rows.length ? productsCost + s.deliveryCost : null }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function ComparePage() {
  const basket = useBasket();
  const district = useAuth((s) => s.user?.business?.district ?? null);
  const items = basket.data?.items ?? [];
  const offers = useQueries({
    queries: items.map((i) => ({ queryKey: ['product', i.productId, 'offers'], queryFn: () => api.products.offers(i.productId) })),
  });
  const suppliers = useQuery({ queryKey: ['suppliers', ''], queryFn: () => api.suppliers.list({ pageSize: 50 }) });
  const optimize = useOptimize();
  const run = () => optimize.mutate({ items, district: district ?? undefined });

  const native = useMainButton({
    text: 'Подобрать лучшую цену',
    onClick: () => items.length > 0 && !optimize.isPending && run(),
    visible: items.length > 0,
    loading: optimize.isPending,
  });

  if (basket.isPending) return <Skeleton className="h-64" />;
  if (basket.isError) return <ErrorState error={basket.error} onRetry={() => basket.refetch()} />;
  if (items.length === 0) {
    return (
      <EmptyState
        title="Нечего сравнивать"
        text="Добавьте товары в закупку — здесь появится сравнение предложений поставщиков по каждому товару."
        action={
          <Link to="/catalog">
            <Button>Перейти в каталог</Button>
          </Link>
        }
      />
    );
  }
  const failed = offers.find((q) => q.isError);
  if (failed) return <ErrorState error={failed.error} onRetry={() => offers.forEach((q) => q.refetch())} />;
  if (offers.some((q) => q.isPending)) return <Skeleton className="h-64" />;

  const rows: Row[] = items.map((item, idx) => {
    const list = [...(offers[idx].data ?? [])].sort((a, b) => Number(a.price) - Number(b.price));
    // Prefer the cheapest offer that covers the need alone; otherwise the cheapest usable one
    const statuses = list.map((o) => ({ o, st: offerStatus(o, Number(item.quantity), district) }));
    const best = (statuses.find((x) => !x.st.blocked && !x.st.partial) ?? statuses.find((x) => !x.st.blocked))?.o;
    return { item, offers: list, bestOfferId: best?.id ?? null };
  });
  const summaries = buildSummaries(rows, district);
  const rating = new Map(suppliers.data?.items.map((s) => [s.id, s]) ?? []);
  const bestSolo = summaries.filter((s) => s.soloTotal != null).sort((a, b) => a.soloTotal! - b.soloTotal!)[0];

  return (
    <div>
      <FlowSteps current={2} />
      <div className="mb-1 flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Сравнение предложений</h1>
        <DemoBadge />
      </div>
      <p className="mb-3 text-sm text-muted">
        {items.length} товаров из закупки · район доставки: {district ?? 'не указан'}
      </p>

      <div className="mb-3 flex gap-2 rounded-xl bg-primary-soft p-3 text-xs text-ink">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
        <span>
          Здесь видно, сколько стоит каждый товар у разных поставщиков. Зелёным отмечена самая низкая цена. Кнопка
          «Подобрать лучшую цену» учтёт ещё доставку и минимальные заказы — и предложит, у кого что купить.
        </span>
      </div>

      {/* One card per product: offers sorted by price, best one explained */}
      <div className="grid gap-3 lg:grid-cols-2">
        {rows.map((r) => (
          <Card key={r.item.id} className="overflow-hidden">
            <Link to={`/products/${r.item.productId}`} className="flex items-baseline justify-between border-b border-line bg-surface-2 px-3 py-2">
              <span className="font-semibold">{r.item.productName}</span>
              <span className="text-xs text-muted">нужно {quantity(r.item.quantity, r.item.unit)}</span>
            </Link>
            <ul className="divide-y divide-line">
              {r.offers.map((o) => {
                const st = offerStatus(o, Number(r.item.quantity), district);
                const best = o.id === r.bestOfferId;
                return (
                  <li key={o.id} className={clsx('px-3 py-2', best && 'bg-success-soft')}>
                    <div className="flex items-baseline justify-between gap-2">
                      <Link to={`/suppliers/${o.supplierId}`} className={clsx('text-sm font-medium', st.blocked && 'text-muted')}>
                        {o.supplierName}
                      </Link>
                      <span className={clsx('tabular text-sm font-semibold', st.blocked && 'text-muted line-through')}>
                        {pricePerUnit(o.price, o.unit)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted">
                      <span>
                        за {quantity(r.item.quantity, r.item.unit)}: <b className="text-ink">{uzs(Number(o.price) * Number(r.item.quantity))}</b> · мин.{' '}
                        {quantity(o.minOrderQuantity, o.unit)} · есть {quantity(o.availableQuantity, o.unit)} · доставка {uzs(o.deliveryCost)} ·{' '}
                        {relativeTime(o.lastUpdated)}
                      </span>
                      {best && <Badge tone="success">Мин. цена</Badge>}
                      {st.blocked && <Badge tone="danger">{st.blocked}</Badge>}
                      {st.partial && <Badge tone="warning">{st.partial}</Badge>}
                    </div>
                  </li>
                );
              })}
            </ul>
            {(() => {
              const usable = r.offers.filter((o) => !offerStatus(o, Number(r.item.quantity), district).blocked);
              const best = usable.find((o) => o.id === r.bestOfferId);
              const next = usable.find((o) => o.id !== r.bestOfferId);
              if (!best) return <p className="border-t border-line px-3 py-2 text-xs text-danger">Нет подходящих предложений для вашего района.</p>;
              return (
                <p className="border-t border-line bg-success-soft/50 px-3 py-2 text-xs">
                  <b>Почему {best.supplierName}:</b> самая низкая цена среди подходящих предложений
                  {next
                    ? ` — на ${uzs((Number(next.price) - Number(best.price)) * Number(r.item.quantity))} дешевле, чем у ${next.supplierName}, за ${quantity(r.item.quantity, r.item.unit)}.`
                    : '.'}
                </p>
              );
            })()}
          </Card>
        ))}

        </div>

      <div>
        <SectionTitle>Поставщики</SectionTitle>
        <Card className="divide-y divide-line">
          {summaries.map((s) => {
            const sp = rating.get(s.id);
            return (
              <Link key={s.id} to={`/suppliers/${s.id}`} className="block px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{s.name}</span>
                  {sp && <VerificationBadge status={sp.verificationStatus} />}
                  <span className="ml-auto text-xs text-muted">★ {sp?.rating ?? '—'}</span>
                </div>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                  <Truck className="size-3" /> {uzs(s.deliveryCost)} · {s.deliveryDays} дн ·{' '}
                  <span className={clsx(s.id === bestSolo?.id && 'font-semibold text-success')}>
                    {s.soloTotal != null ? `вся закупка ${uzs(s.soloTotal)}` : `покрывает ${s.covered} из ${rows.length}`}
                  </span>
                </p>
              </Link>
            );
          })}
        </Card>
      </div>

      {!native && (
        <div className="sticky bottom-[calc(76px+var(--safe-bottom))] z-20 mt-4 lg:bottom-4">
          <Button size="lg" className="w-full shadow-lg lg:w-auto" onClick={run} loading={optimize.isPending}>
            <Sparkles className="size-5" /> Подобрать лучшую цену
          </Button>
        </div>
      )}
    </div>
  );
}
