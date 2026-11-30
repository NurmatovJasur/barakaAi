import clsx from 'clsx';
import { Heart, Minus, Plus, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ProductSummaryDto, Unit } from '@smp/shared';
import { useBasket, useBasketMutations } from '../hooks/useBasket';
import { useFavoriteIds, useToggleFavorite } from '../hooks/useFavorites';
import { AddToBasketDialog } from './AddToBasketDialog';
import { ProductIcon } from './ProductIcon';
import { Skeleton } from './ui';
import { plural, quantity, relativeTime, unitLabel } from '../utils/format';

const STEP: Record<Unit, number> = { KG: 5, L: 5, PCS: 30, PACK: 1, DOZEN: 1 };
const DEFAULT_QTY: Record<Unit, number> = { KG: 10, L: 10, PCS: 30, PACK: 5, DOZEN: 5 };
const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });

/** First quantity offered when adding: a typical amount, but never below the smallest minimum order. */
export function defaultQuantity(p: Pick<ProductSummaryDto, 'unit' | 'minOrderQuantity'>) {
  return Math.max(DEFAULT_QTY[p.unit], Math.ceil(Number(p.minOrderQuantity ?? 0)));
}

export function PriceRange({ p, className }: { p: ProductSummaryDto; className?: string }) {
  if (!p.minPrice) return <p className={clsx('text-sm text-danger', className)}>Нет предложений</p>;
  const min = Number(p.minPrice);
  const max = Number(p.maxPrice ?? p.minPrice);
  return (
    <p className={clsx('tabular leading-tight', className)}>
      <span className="text-lg font-bold">{max > min ? `${nf.format(min)} – ${nf.format(max)}` : nf.format(min)}</span>{' '}
      <span className="text-xs text-muted">сум/{unitLabel(p.unit)}</span>
    </p>
  );
}

/** Inline − qty + control bound to the basket. */
export function BasketStepper({ p, size = 'md' }: { p: ProductSummaryDto; size?: 'md' | 'lg' }) {
  const basket = useBasket();
  const { add, set, remove } = useBasketMutations();
  const [editing, setEditing] = useState(false);
  const item = basket.data?.items.find((i) => i.productId === p.id);
  const disabled = !p.minPrice;
  const h = size === 'lg' ? 'h-11' : 'h-9';

  if (!item) {
    return (
      <button
        disabled={disabled}
        onClick={() => add.mutate({ productId: p.id, quantity: defaultQuantity(p), unit: p.unit, name: p.name })}
        className={clsx(
          'inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-white transition hover:bg-primary-600 disabled:opacity-40',
          h,
        )}
      >
        <ShoppingCart className="size-4" /> В корзину
      </button>
    );
  }

  const q = Number(item.quantity);
  const step = STEP[p.unit];
  const dec = () => (q - step <= 0 ? remove.mutate(item.id) : set.mutate({ productId: p.id, quantity: q - step, unit: p.unit }));
  const inc = () => set.mutate({ productId: p.id, quantity: q + step, unit: p.unit });
  return (
    <>
      <div className={clsx('flex w-full items-center justify-between rounded-lg bg-primary-soft text-primary', h)}>
        <button aria-label={`Меньше ${p.name}`} onClick={dec} className={clsx('flex items-center justify-center rounded-lg px-3', h)}>
          <Minus className="size-4" />
        </button>
        <button
          onClick={() => setEditing(true)}
          aria-label={`Количество ${p.name}: ${quantity(q, p.unit)}, изменить`}
          className="tabular text-sm font-semibold"
        >
          {quantity(q, p.unit)}
        </button>
        <button aria-label={`Больше ${p.name}`} onClick={inc} className={clsx('flex items-center justify-center rounded-lg px-3', h)}>
          <Plus className="size-4" />
        </button>
      </div>
      {editing && (
        <AddToBasketDialog productId={p.id} productName={p.name} unit={p.unit} initial={q} onClose={() => setEditing(false)} />
      )}
    </>
  );
}

export function FavoriteButton({ p, className }: { p: Pick<ProductSummaryDto, 'id' | 'name'>; className?: string }) {
  const ids = useFavoriteIds();
  const toggle = useToggleFavorite();
  const on = ids.has(p.id);
  return (
    <button
      aria-label={on ? `Убрать ${p.name} из избранного` : `Добавить ${p.name} в избранное`}
      aria-pressed={on}
      onClick={(e) => {
        e.preventDefault();
        toggle.mutate({ productId: p.id, on: !on, name: p.name });
      }}
      className={clsx('flex size-9 items-center justify-center rounded-full bg-surface/90 shadow-sm backdrop-blur', className)}
    >
      <Heart className={clsx('size-[18px]', on ? 'fill-danger text-danger' : 'text-muted')} />
    </button>
  );
}

export function ProductCard({ p }: { p: ProductSummaryDto }) {
  const available = p.offerCount > 0;
  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface transition hover:shadow-md">
      <div className="relative">
        <Link to={`/products/${p.id}`} className="block aspect-square overflow-hidden bg-surface-2" aria-label={p.name}>
          {p.imageUrl ? (
            <img
              src={p.imageUrl}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="size-full object-cover transition duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex size-full items-center justify-center">
              <ProductIcon category={p.category.slug} size="lg" />
            </div>
          )}
        </Link>
        <FavoriteButton p={p} className="absolute top-2 right-2" />
        {p.offerCount > 1 && (
          <span className="absolute bottom-2 left-2 rounded-md bg-surface/95 px-1.5 py-0.5 text-[11px] font-semibold text-ink shadow-sm">
            {p.offerCount} {plural(p.offerCount, ['поставщик', 'поставщика', 'поставщиков'])}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <PriceRange p={p} />
        <Link to={`/products/${p.id}`} className="line-clamp-2 text-sm font-medium hover:text-primary">
          {p.name}
        </Link>
        <p className="text-xs text-muted">
          {p.category.name} · за {unitLabel(p.unit)}
        </p>
        <p className="text-xs text-muted">
          {available ? (
            <>
              <span className="font-medium text-success">В наличии</span>
              {p.minOrderQuantity && ` · от ${quantity(p.minOrderQuantity, p.unit)}`}
            </>
          ) : (
            <span className="font-medium text-danger">Нет в наличии</span>
          )}
        </p>
        {p.priceUpdatedAt && <p className="text-[11px] text-muted">Цена обновлена {relativeTime(p.priceUpdatedAt)}</p>}
        <div className="mt-auto pt-2">
          <BasketStepper p={p} />
        </div>
      </div>
    </article>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true" aria-label="Загрузка">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-line bg-surface">
          <Skeleton className="aspect-square rounded-none" />
          <div className="space-y-2 p-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
