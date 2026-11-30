import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowDownRight, ChevronRight, RotateCcw, ShieldAlert, Star, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CATEGORY_LABELS, CATEGORY_SLUGS, type BestOfferDto, type ProductSummaryDto } from '@smp/shared';
import { api, errorMessage } from '../../services/api';
import { useBasket, useBasketMutations } from '../../hooks/useBasket';
import { useUi } from '../../stores/ui';
import { toast } from '../../stores/toast';
import { HeroCarousel, type Slide } from '../../components/HeroCarousel';
import { ProductCard, ProductGridSkeleton, defaultQuantity } from '../../components/ProductCard';
import { ProductIcon } from '../../components/ProductIcon';
import { Button, DemoBadge, ErrorState, Skeleton } from '../../components/ui';
import { date, percent, pricePerUnit, quantity, uzs } from '../../utils/format';
import { GroupBuyStrip } from '../groupBuy/GroupBuyStrip';
import { ForecastHighlights } from '../forecast/ForecastHighlights';
import { PhotoPriceCta } from '../photoPrice/PhotoPriceCta';

function Section({ title, action, children, id }: { title: string; action?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="mt-8 scroll-mt-28">
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 className="text-xl font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const MoreLink = ({ to, label = 'Смотреть все' }: { to: string; label?: string }) => (
  <Link to={to} className="inline-flex items-center gap-0.5 text-sm font-medium text-primary">
    {label} <ChevronRight className="size-4" />
  </Link>
);

function BestOfferCard({ o }: { o: BestOfferDto }) {
  const { add } = useBasketMutations();
  return (
    <article className="flex w-64 shrink-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <Link to={`/products/${o.productId}`} className="flex items-center gap-3 p-3">
        <ProductIcon category={o.categorySlug} imageUrl={o.productImageUrl} alt="" />
        <div className="min-w-0">
          <p className="truncate font-medium">{o.productName}</p>
          <p className="tabular font-bold">{pricePerUnit(o.price, o.unit)}</p>
        </div>
      </Link>
      <div className="flex-1 space-y-1 px-3 text-xs text-muted">
        <p className="font-semibold text-success">
          На {o.belowAvgPercent.toString().replace('.', ',')}% дешевле среднего ({pricePerUnit(o.marketAvgPrice, o.unit)})
        </p>
        <Link to={`/suppliers/${o.supplierId}`} className="flex items-center gap-1 font-medium text-ink hover:underline">
          {o.supplierName}
          {o.supplierRating && (
            <span className="flex items-center gap-0.5 font-normal text-muted">
              <Star className="size-3 fill-[#f59e0b] text-[#f59e0b]" />
              {o.supplierRating}
            </span>
          )}
        </Link>
        <p className="flex items-center gap-1">
          <ShieldAlert className="size-3" /> Не проверен · мин. заказ {quantity(o.minOrderQuantity, o.unit)}
        </p>
        <p className="flex items-center gap-1">
          <Truck className="size-3" /> Доставка {uzs(o.deliveryCost)} · {o.estimatedDeliveryDays} дн
        </p>
      </div>
      <div className="p-3">
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          onClick={() =>
            add.mutate({
              productId: o.productId,
              unit: o.unit,
              name: o.productName,
              quantity: defaultQuantity({ unit: o.unit, minOrderQuantity: o.minOrderQuantity }),
            })
          }
        >
          В корзину
        </Button>
      </div>
    </article>
  );
}

export function DashboardPage() {
  const basket = useBasket();
  const { replace } = useBasketMutations();
  const openCart = useUi((s) => s.openCart);
  const products = useQuery({
    queryKey: ['products', 'popular-all'],
    queryFn: () => api.products.list({ sort: 'popular', pageSize: 50 }),
  });
  const best = useQuery({ queryKey: ['offers', 'best'], queryFn: () => api.offers.best(10) });
  const drops = useQuery({ queryKey: ['dashboard', 'drops'], queryFn: () => api.dashboard.priceChanges('down') });
  const recent = useQuery({ queryKey: ['dashboard', 'recent'], queryFn: api.dashboard.recentPurchases });

  const basketIds = basket.data?.items.map((i) => i.productId) ?? [];
  const relatedIds = basketIds.length ? basketIds : (products.data?.items.slice(0, 3).map((p) => p.id) ?? []);
  const related = useQuery({
    queryKey: ['products', 'related', relatedIds],
    queryFn: () => api.products.related(relatedIds, 4),
    enabled: relatedIds.length > 0,
  });

  const repeat = useMutation({
    mutationFn: api.purchases.repeat,
    onSuccess: (b) => {
      replace(b);
      toast.success('Товары из прошлой закупки добавлены в корзину');
      openCart();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  // Category tiles use a real product photo from that category
  const all = products.data?.items ?? [];
  const categories = CATEGORY_SLUGS.map((slug) => {
    const inCat = all.filter((p) => p.category.slug === slug);
    return { slug, label: CATEGORY_LABELS[slug], count: inCat.length, cover: inCat.find((p) => p.imageUrl) as ProductSummaryDto | undefined };
  }).filter((c) => c.count > 0);

  const slides: Slide[] = [
    {
      id: 'start',
      tone: 'primary',
      title: 'Закупайте выгоднее с BarakaAI',
      text: 'Сравнивайте поставщиков, находите лучшие цены и оптимизируйте закупки в одном месте.',
      action: (
        <Link to="/catalog" className="inline-flex h-11 items-center rounded-xl bg-white px-5 text-sm font-semibold text-primary">
          Начать закупку
        </Link>
      ),
    },
    {
      id: 'offers',
      tone: 'warm',
      title: best.data?.length ? `${best.data.length} предложений дешевле рынка` : 'Выгодные предложения поставщиков',
      text: 'Цены ниже среднего по актуальным предложениям. Добавляйте в корзину в один клик.',
      action: (
        <a href="#best" className="inline-flex h-11 items-center rounded-xl bg-[#1f2937] px-5 text-sm font-semibold text-white">
          Смотреть предложения
        </a>
      ),
    },
    {
      id: 'optimize',
      tone: 'dark',
      title: basketIds.length ? `В корзине ${basketIds.length} товаров` : 'Один заказ — несколько поставщиков',
      text: 'BarakaAI разделит закупку между поставщиками так, чтобы итог с доставкой был минимальным.',
      action: basketIds.length ? (
        <button onClick={openCart} className="inline-flex h-11 items-center rounded-xl bg-white px-5 text-sm font-semibold text-[#0f172a]">
          Оптимизировать закупку
        </button>
      ) : (
        <Link to="/catalog" className="inline-flex h-11 items-center rounded-xl bg-white px-5 text-sm font-semibold text-[#0f172a]">
          Выбрать товары
        </Link>
      ),
    },
  ];

  return (
    <div>
      <HeroCarousel slides={slides} />

      <Section title="Категории">
        {products.isPending ? (
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="aspect-square" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
            {categories.map((c) => (
              <Link key={c.slug} to={`/catalog?category=${c.slug}`} className="group flex flex-col items-center gap-1.5 text-center">
                <span className="block aspect-square w-full overflow-hidden rounded-2xl bg-surface-2">
                  {c.cover?.imageUrl ? (
                    <img src={c.cover.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover transition group-hover:scale-105" />
                  ) : (
                    <span className="flex size-full items-center justify-center">
                      <ProductIcon category={c.slug} size="lg" />
                    </span>
                  )}
                </span>
                <span className="text-xs font-medium sm:text-sm">{c.label}</span>
              </Link>
            ))}
          </div>
        )}
      </Section>

      <Section title="Популярные товары" action={<MoreLink to="/catalog?sort=popular" />}>
        {products.isPending ? (
          <ProductGridSkeleton count={4} />
        ) : products.isError ? (
          <ErrorState error={products.error} onRetry={() => products.refetch()} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {all.slice(0, 8).map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        )}
      </Section>

      <Section id="best" title="Выгодные предложения поставщиков" action={<DemoBadge />}>
        {best.isPending ? (
          <Skeleton className="h-56" />
        ) : best.data && best.data.length > 0 ? (
          <div className="scrollbar-none -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
            {best.data.map((o) => (
              <BestOfferCard key={o.id} o={o} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">Сейчас нет предложений заметно дешевле среднего.</p>
        )}
      </Section>

      <Section title="Совместные закупки" action={<MoreLink to="/group-buying" />}>
        <GroupBuyStrip />
      </Section>

      <Section title="Рекомендации AI" action={<MoreLink to="/forecast" label="Прогноз спроса" />}>
        <p className="mb-2 text-xs text-muted">По вашим прошлым закупкам — статистическая модель, не прогноз рынка.</p>
        <ForecastHighlights />
      </Section>

      <PhotoPriceCta className="mt-8" />

      {related.data && related.data.length > 0 && (
        <Section title={basketIds.length ? 'Часто покупают вместе с вашей корзиной' : 'Часто покупают вместе'}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {related.data.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        </Section>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="text-xl font-bold">Подешевело</h2>
            <MoreLink to="/alerts" label="Все изменения" />
          </div>
          <div className="divide-y divide-line rounded-xl border border-line bg-surface">
            {drops.isPending ? (
              <div className="p-3">
                <Skeleton className="h-24" />
              </div>
            ) : drops.data && drops.data.length > 0 ? (
              drops.data.slice(0, 5).map((c) => (
                <Link key={`${c.productId}${c.supplierId}`} to={`/products/${c.productId}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-surface-2">
                  <ArrowDownRight className="size-4 text-success" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.productName}</span>
                    <span className="block text-xs text-muted">{c.supplierName}</span>
                  </span>
                  <span className="text-right">
                    <span className="tabular block text-sm">{pricePerUnit(c.currentPrice, c.unit)}</span>
                    <span className="tabular block text-xs font-semibold text-success">{percent(c.changePercent)}</span>
                  </span>
                </Link>
              ))
            ) : (
              <p className="p-4 text-sm text-muted">Снижений цен не было.</p>
            )}
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="text-xl font-bold">Повторить закупку</h2>
            <MoreLink to="/purchases" label="История" />
          </div>
          <div className="divide-y divide-line rounded-xl border border-line bg-surface">
            {recent.isPending ? (
              <div className="p-3">
                <Skeleton className="h-24" />
              </div>
            ) : recent.data && recent.data.length > 0 ? (
              recent.data.slice(0, 4).map((p) => (
                <div key={p.id} className="flex items-center gap-3 px-3 py-2.5">
                  <Link to={`/purchases/${p.id}`} className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{date(p.createdAt)}</span>
                    <span className="block text-xs text-muted">
                      {p.itemCount} поз. · {uzs(p.totalCost)}
                    </span>
                  </Link>
                  <Button size="sm" variant="secondary" loading={repeat.isPending && repeat.variables === p.id} onClick={() => repeat.mutate(p.id)}>
                    <RotateCcw className="size-4" /> Повторить
                  </Button>
                </div>
              ))
            ) : (
              <p className="p-4 text-sm text-muted">Закупок пока нет.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
