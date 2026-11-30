import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useSearchParams } from 'react-router-dom';
import { CATEGORY_LABELS, CATEGORY_SLUGS, type CategorySlug } from '@smp/shared';
import { api } from '../../services/api';
import { Button, EmptyState, ErrorState } from '../../components/ui';
import { ProductCard, ProductGridSkeleton } from '../../components/ProductCard';

type Sort = 'popular' | 'name' | 'price_asc' | 'price_desc';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'popular', label: 'Популярные' },
  { value: 'price_asc', label: 'Сначала дешевле' },
  { value: 'price_desc', label: 'Сначала дороже' },
  { value: 'name', label: 'По названию' },
];

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const category = (params.get('category') as CategorySlug | null) ?? undefined;
  const sort = (params.get('sort') as Sort | null) ?? 'popular';
  const inStock = params.get('stock') === '1';
  const page = Number(params.get('page') ?? 1);

  const set = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const q = useQuery({
    queryKey: ['products', { search, category, sort, inStock, page }],
    queryFn: () => api.products.list({ search, category, sort, inStock: inStock || undefined, page, pageSize: 12 }),
    placeholderData: keepPreviousData,
  });

  const title = search ? `Поиск: «${search}»` : category ? CATEGORY_LABELS[category] : 'Каталог';

  const categoryButtons = (vertical: boolean) => (
    <>
      {[undefined, ...CATEGORY_SLUGS].map((c) => (
        <button
          key={c ?? 'all'}
          onClick={() => set({ category: c })}
          aria-pressed={category === c}
          className={clsx(
            'shrink-0 text-sm font-medium',
            vertical ? 'w-full rounded-lg px-3 py-2 text-left' : 'rounded-full border px-3 py-1.5',
            category === c
              ? vertical
                ? 'bg-primary-soft text-primary'
                : 'border-primary bg-primary text-white'
              : vertical
                ? 'hover:bg-surface-2'
                : 'border-line bg-surface',
          )}
        >
          {c ? CATEGORY_LABELS[c] : 'Все товары'}
        </button>
      ))}
    </>
  );

  return (
    <div className="lg:flex lg:gap-6">
      <aside className="hidden w-56 shrink-0 lg:block">
        <p className="mb-2 px-3 text-xs font-semibold tracking-wide text-muted uppercase">Категории</p>
        <div className="space-y-0.5">{categoryButtons(true)}</div>
        <label className="mt-4 flex cursor-pointer items-center gap-2 px-3 text-sm">
          <input type="checkbox" checked={inStock} onChange={(e) => set({ stock: e.target.checked ? '1' : undefined })} className="size-4" />
          Только в наличии
        </label>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="text-sm text-muted">{q.data ? `Найдено: ${q.data.total}` : ' '}</p>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm lg:hidden">
              <input type="checkbox" checked={inStock} onChange={(e) => set({ stock: e.target.checked ? '1' : undefined })} className="size-4" />
              В наличии
            </label>
            <select
              aria-label="Сортировка"
              value={sort}
              onChange={(e) => set({ sort: e.target.value })}
              className="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="scrollbar-none -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 lg:hidden">{categoryButtons(false)}</div>

        {search && (
          <button onClick={() => set({ q: undefined })} className="mb-3 text-sm font-medium text-primary">
            Сбросить поиск ×
          </button>
        )}

        {q.isPending ? (
          <ProductGridSkeleton />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.data.items.length === 0 ? (
          <EmptyState
            title="Ничего не найдено"
            text="Попробуйте другое название или выберите другую категорию."
            action={
              <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>
                Показать все товары
              </Button>
            }
          />
        ) : (
          <div className={clsx('grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 xl:grid-cols-4', q.isPlaceholderData && 'opacity-60')}>
            {q.data.items.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        )}

        {q.data && q.data.totalPages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>
              Назад
            </Button>
            <span className="text-sm text-muted">
              {page} из {q.data.totalPages}
            </span>
            <Button variant="secondary" size="sm" disabled={page >= q.data.totalPages} onClick={() => set({ page: String(page + 1) })}>
              Далее
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
