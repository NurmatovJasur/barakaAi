import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Clock, Truck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PRODUCT_PHOTOS } from '@smp/shared';
import { api } from '../../services/api';
import { Badge, Card, DemoBadge, EmptyState, ErrorState, FreshnessBadge, QualityBadge, SectionTitle, Skeleton, VerificationBadge } from '../../components/ui';
import { ProductIcon } from '../../components/ProductIcon';
import { BasketStepper, FavoriteButton, defaultQuantity } from '../../components/ProductCard';
import { offerStatus } from '../../lib/offerStatus';
import { useAuth } from '../../stores/auth';
import { WatchPriceButton } from '../priceRules/WatchPriceButton';
import { PriceHistoryChart } from '../analytics/PriceHistoryChart';
import { pricePerUnit, quantity, relativeTime, uzs } from '../../utils/format';
import { useBasket } from '../../hooks/useBasket';

export function ProductPage() {
  const { id = '' } = useParams();
  const product = useQuery({ queryKey: ['product', id], queryFn: () => api.products.get(id) });
  const offers = useQuery({ queryKey: ['product', id, 'offers'], queryFn: () => api.products.offers(id) });
  const basket = useBasket();
  const inBasket = basket.data?.items.find((i) => i.productId === id);
  const district = useAuth((st) => st.user?.business?.district ?? null);

  if (product.isError) return <ErrorState error={product.error} onRetry={() => product.refetch()} />;
  const p = product.data;
  const need = inBasket ? Number(inBasket.quantity) : p ? defaultQuantity(p) : 0;
  const bestId = offers.data
    ?.filter((o) => {
      const st = offerStatus(o, need, district);
      return !st.blocked && !st.partial;
    })
    .sort((a, b) => Number(a.price) - Number(b.price))[0]?.id;
  const photo = p ? Object.values(PRODUCT_PHOTOS).find((ph) => ph.url === p.imageUrl) : undefined;

  return (
    <div>
      {p ? (
        <Card className="flex items-start gap-3 p-4">
          <ProductIcon category={p.category.slug} size="lg" imageUrl={p.imageUrl} alt={p.name} />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold">{p.name}</h1>
            <p className="text-sm text-muted">{p.category.name}{p.description ? ` · ${p.description}` : ''}</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span>
                Мин: <b className="tabular">{pricePerUnit(p.minPrice, p.unit)}</b>
              </span>
              <span className="text-muted">
                Средняя: <span className="tabular">{pricePerUnit(p.avgPrice, p.unit)}</span>
              </span>
            </div>
            <p className="mt-1 text-[11px] text-muted">Цены обновлены {relativeTime(p.priceUpdatedAt)}</p>
            {photo && (
              <p className="mt-0.5 text-[11px] text-muted">
                Фото иллюстративное: {photo.author},{' '}
                <a href={photo.source} target="_blank" rel="noreferrer noopener" className="underline">
                  {photo.license}
                </a>
              </p>
            )}
          </div>
        </Card>
      ) : (
        <Skeleton className="h-28" />
      )}

      {p && (
        <div className="mt-3 flex items-center gap-2">
          <div className="flex-1">
            <BasketStepper p={p} size="lg" />
          </div>
          <FavoriteButton p={p} className="size-11 border border-line" />
        </div>
      )}
      {p && p.minPrice && (
        <WatchPriceButton productId={p.id} productName={p.name} unit={p.unit} currentMinPrice={p.minPrice} className="mt-2" />
      )}

      <SectionTitle action={<DemoBadge />}>Предложения поставщиков</SectionTitle>
      {offers.isPending ? (
        <Skeleton className="h-48" />
      ) : offers.isError ? (
        <ErrorState error={offers.error} onRetry={() => offers.refetch()} />
      ) : offers.data.length === 0 ? (
        <EmptyState title="Нет предложений" text="Ни один поставщик сейчас не предлагает этот товар." />
      ) : (
        <div className="grid gap-2 lg:grid-cols-2">
          {offers.data.map((o) => {
            const unusable = o.availabilityStatus === 'OUT_OF_STOCK' || o.dataQualityStatus === 'EXPIRED' || o.dataQualityStatus === 'INVALID';
            const isBest = o.id === bestId;
            return (
              <Card key={o.id} className={`p-3 ${unusable ? 'opacity-60' : ''} ${isBest ? 'border-success ring-1 ring-success' : ''}`}>
                {isBest && <Badge tone="success" className="mb-1">Лучшая цена для вашего района</Badge>}
                <Link to={`/suppliers/${o.supplierId}`} className="flex items-center gap-2">
                  <span className="font-medium">{o.supplierName}</span>
                  <VerificationBadge status={o.supplierVerification} />
                  <ChevronRight className="ml-auto size-4 text-muted" />
                </Link>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="tabular text-lg font-semibold">{pricePerUnit(o.price, o.unit)}</span>
                  <div className="flex gap-1">
                    <FreshnessBadge level={o.freshness} />
                    <QualityBadge status={o.dataQualityStatus} />
                    {o.availabilityStatus === 'OUT_OF_STOCK' && <Badge tone="danger">Нет в наличии</Badge>}
                    {o.availabilityStatus === 'LIMITED' && <Badge tone="warning">Мало</Badge>}
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted">
                  <span>Мин. заказ: <b className="text-ink">{quantity(o.minOrderQuantity, o.unit)}</b></span>
                  <span>Доступно: <b className="text-ink">{quantity(o.availableQuantity, o.unit)}</b></span>
                  <span className="flex items-center gap-1"><Truck className="size-3" /> {uzs(o.deliveryCost)}</span>
                  <span className="flex items-center gap-1"><Clock className="size-3" /> {o.estimatedDeliveryDays} дн · {relativeTime(o.lastUpdated)}</span>
                </div>
                <p className="mt-2 text-sm">
                  За {quantity(need, o.unit)}: <b className="tabular">{uzs(Number(o.price) * need)}</b>
                  <span className="text-muted"> + доставка {uzs(o.deliveryCost)}</span>
                </p>
                <p className="mt-1 truncate text-[11px] text-muted">
                  Зоны: {o.deliveryZones.includes('ALL') ? 'весь Ташкент' : o.deliveryZones.join(', ')}
                </p>
                {o.dataQualityNotes.length > 0 && <p className="mt-1 text-[11px] text-warning">{o.dataQualityNotes.join('; ')}</p>}
              </Card>
            );
          })}
        </div>
      )}

      <SectionTitle>История цен</SectionTitle>
      <PriceHistoryChart productId={id} />

    </div>
  );
}
