import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ChevronDown, ChevronLeft, ChevronRight, LayoutGrid, Search, ShoppingCart, Table2, Trophy, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORY_LABELS, CATEGORY_SLUGS, type CategorySlug } from '@smp/shared';
import { ApiError } from '../../services/api';
import { useBasketMutations } from '../../hooks/useBasket';
import { defaultQuantity } from '../../components/ProductCard';
import { ProductIcon } from '../../components/ProductIcon';
import { Badge, Card, DemoBadge, EmptyState, ErrorState, Skeleton } from '../../components/ui';
import { pricePerUnit, quantity, relativeTime, unitLabel, uzs } from '../../utils/format';
import { pricesApi, type PriceBoardRow, type PriceSort } from './api';
import { boardStatus } from './status';

type View = 'cards' | 'table';
const VIEW_KEY = 'prices:view';
const PAGE_SIZE = 24;

function readView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'cards';
  } catch {
    return 'cards';
  }
}
function saveView(v: View) {
  try {
    localStorage.setItem(VIEW_KEY, v);
  } catch {
    // storage unavailable (private mode) — keep in memory only
  }
}

const SORTS: { value: PriceSort; label: string }[] = [
  { value: 'updated', label: 'Сначала свежие' },
  { value: 'price_asc', label: 'Сначала дешёвые' },
  { value: 'price_desc', label: 'Сначала дорогие' },
  { value: 'name', label: 'По названию' },
];

const inputCls = 'h-10 rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-primary';

export function PriceBoardPage() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [category, setCategory] = useState<CategorySlug | ''>('');
  const [supplierId, setSupplierId] = useState('');
  const [inStock, setInStock] = useState(false);
  const [maxMoq, setMaxMoq] = useState('');
  const [sort, setSort] = useState<PriceSort>('updated');
  const [page, setPage] = useState(1);
  const [view, setView] = useState<View>(readView);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  // Any filter change returns to the first page
  useEffect(() => setPage(1), [debounced, category, supplierId, inStock, maxMoq, sort]);

  const moq = Number(maxMoq);
  const filters = {
    search: debounced || undefined,
    category: category || undefined,
    supplierId: supplierId || undefined,
    inStock,
    maxMoq: maxMoq !== '' && moq > 0 ? moq : undefined,
    sort,
    page,
    pageSize: PAGE_SIZE,
  };
  const board = useQuery({
    queryKey: ['prices', 'board', filters],
    queryFn: () => pricesApi.board(filters),
    placeholderData: keepPreviousData,
  });
  const suppliers = useQuery({ queryKey: ['prices', 'suppliers-summary'], queryFn: pricesApi.suppliersSummary });

  const changeView = (v: View) => {
    setView(v);
    saveView(v);
  };
  const data = board.data;

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">Цены поставщиков</h1>
        {(data?.isDemo ?? true) && <DemoBadge />}
      </div>
      <p className="mb-3 text-xs text-muted">
        Обновлено {data ? relativeTime(data.lastUpdated) : '…'} · показываем все предложения, включая устаревшие и
        истёкшие — с пометками
      </p>

      {/* Filters */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск товара: сахар, мука, rice…"
            aria-label="Поиск товара"
            className={clsx(inputCls, 'w-full pl-9')}
          />
        </div>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Категория">
          <Chip active={category === ''} onClick={() => setCategory('')}>
            Все
          </Chip>
          {CATEGORY_SLUGS.map((c) => (
            <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
              {CATEGORY_LABELS[c]}
            </Chip>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <select
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            aria-label="Поставщик"
            className={clsx(inputCls, 'col-span-2 min-w-0 sm:col-span-1')}
          >
            <option value="">Все поставщики</option>
            {suppliers.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.companyName}
              </option>
            ))}
          </select>
          <label className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-xs text-muted">Мин. заказ до</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              value={maxMoq}
              onChange={(e) => setMaxMoq(e.target.value)}
              placeholder="любой"
              className={clsx(inputCls, 'w-full min-w-0')}
            />
          </label>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as PriceSort)}
            aria-label="Сортировка"
            className={clsx(inputCls, 'min-w-0')}
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm">
            <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} className="size-4 accent-primary" />
            Только в наличии
          </label>
        </div>
      </div>

      <div className="mt-3 mb-2 flex items-center justify-between">
        <p className="text-xs text-muted">{data ? `Найдено предложений: ${data.total}` : ' '}</p>
        <div className="flex rounded-lg bg-surface-2 p-0.5" role="group" aria-label="Вид">
          <ViewButton active={view === 'cards'} onClick={() => changeView('cards')} label="Карточки">
            <LayoutGrid className="size-4" />
          </ViewButton>
          <ViewButton active={view === 'table'} onClick={() => changeView('table')} label="Таблица">
            <Table2 className="size-4" />
          </ViewButton>
        </div>
      </div>

      {board.isPending ? (
        <BoardSkeleton />
      ) : board.isError ? (
        <ErrorState error={board.error} onRetry={() => board.refetch()} />
      ) : data!.items.length === 0 ? (
        <EmptyState title="Ничего не найдено" text="Измените поиск или сбросьте фильтры." />
      ) : (
        <div className={clsx(board.isPlaceholderData && 'opacity-60 transition-opacity')}>
          {view === 'table' ? <BoardTable rows={data!.items} /> : <BoardCards rows={data!.items} />}
          {data!.totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-center gap-3" aria-label="Страницы">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                aria-label="Предыдущая страница"
                className="flex size-9 items-center justify-center rounded-lg border border-line bg-surface disabled:opacity-40"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="tabular text-sm">
                {data!.page} из {data!.totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(data!.totalPages, p + 1))}
                disabled={page >= data!.totalPages}
                aria-label="Следующая страница"
                className="flex size-9 items-center justify-center rounded-lg border border-line bg-surface disabled:opacity-40"
              >
                <ChevronRight className="size-4" />
              </button>
            </nav>
          )}
        </div>
      )}

      <SavedObservations />
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        'h-8 shrink-0 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition',
        active ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink',
      )}
    >
      {children}
    </button>
  );
}

function ViewButton({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      title={label}
      className={clsx('flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium', active ? 'bg-surface text-ink shadow-sm' : 'text-muted')}
    >
      {children}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function StatusBadges({ row }: { row: PriceBoardRow }) {
  const st = boardStatus(row);
  return (
    <div className="flex flex-wrap gap-1">
      {row.isCheapest && (
        <Badge tone="primary">
          <Trophy className="size-3" /> Лучшая цена
        </Badge>
      )}
      <Badge tone={st.tone}>{st.label}</Badge>
    </div>
  );
}

function AddButton({ row, compact }: { row: PriceBoardRow; compact?: boolean }) {
  const { add } = useBasketMutations();
  // The basket holds products; the optimizer later picks a usable offer. Without any usable offer it can't.
  const disabled = !row.productMinPrice;
  return (
    <button
      disabled={disabled || add.isPending}
      title={disabled ? 'Нет актуальных предложений по этому товару' : undefined}
      aria-label={`Добавить ${row.productName} в корзину`}
      onClick={() =>
        add.mutate({
          productId: row.productId,
          quantity: defaultQuantity({ unit: row.unit, minOrderQuantity: row.minOrderQuantity }),
          unit: row.unit,
          name: row.productName,
        })
      }
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-semibold text-white transition hover:bg-primary-600 disabled:opacity-40',
        compact ? 'h-8 px-3 whitespace-nowrap' : 'h-9 w-full',
      )}
    >
      <ShoppingCart className="size-4" /> В корзину
    </button>
  );
}

function BoardTable({ rows }: { rows: PriceBoardRow[] }) {
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[860px] text-sm">
        <caption className="sr-only">Предложения поставщиков</caption>
        <thead className="bg-surface-2 text-left text-[11px] uppercase tracking-wide text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">Товар</th>
            <th scope="col" className="px-3 py-2 font-semibold">Поставщик</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">Цена</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">Мин. заказ</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">Доступно</th>
            <th scope="col" className="px-3 py-2 font-semibold">Доставка</th>
            <th scope="col" className="px-3 py-2 font-semibold">Обновлено</th>
            <th scope="col" className="px-3 py-2 font-semibold">Статус</th>
            <th scope="col" className="px-3 py-2"><span className="sr-only">Действие</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={clsx('border-t border-line', r.isCheapest && 'bg-primary-soft/40')}>
              <td className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <ProductIcon category={r.categorySlug} imageUrl={r.productImageUrl} size="sm" />
                  <div className="min-w-0">
                    <Link to={`/products/${r.productId}`} className="font-medium hover:text-primary">
                      {r.productName}
                    </Link>
                    <p className="text-[11px] text-muted">{r.categoryName}</p>
                  </div>
                </div>
              </td>
              <td className="px-3 py-2">
                <Link to={`/suppliers/${r.supplierId}`} className="hover:text-primary">
                  {r.supplierName}
                </Link>
                {r.isDemo && <DemoBadge className="ml-1" />}
              </td>
              <td className="tabular px-3 py-2 text-right font-semibold whitespace-nowrap">{pricePerUnit(r.price, r.unit)}</td>
              <td className="tabular px-3 py-2 text-right whitespace-nowrap">{quantity(r.minOrderQuantity, r.unit)}</td>
              <td className="tabular px-3 py-2 text-right whitespace-nowrap">{quantity(r.availableQuantity, r.unit)}</td>
              <td className="px-3 py-2 whitespace-nowrap">
                {Number(r.deliveryCost) > 0 ? uzs(r.deliveryCost) : 'Бесплатно'} · {r.estimatedDeliveryDays} дн
              </td>
              <td className="px-3 py-2 whitespace-nowrap text-muted">{relativeTime(r.lastUpdated)}</td>
              <td className="px-3 py-2">
                <StatusBadges row={r} />
              </td>
              <td className="px-3 py-2 text-right">
                <AddButton row={r} compact />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function BoardCards({ rows }: { rows: PriceBoardRow[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((r) => (
        <li key={r.id}>
          <Card className={clsx('flex h-full flex-col gap-2 p-3', r.isCheapest && 'border-primary')}>
            <div className="flex items-start gap-3">
              <ProductIcon category={r.categorySlug} imageUrl={r.productImageUrl} />
              <div className="min-w-0 flex-1">
                <Link to={`/products/${r.productId}`} className="line-clamp-1 font-medium hover:text-primary">
                  {r.productName}
                </Link>
                <p className="text-[11px] text-muted">{r.categoryName}</p>
                <Link to={`/suppliers/${r.supplierId}`} className="text-xs text-primary hover:underline">
                  {r.supplierName}
                </Link>
              </div>
              {r.isDemo && <DemoBadge />}
            </div>
            <p className="tabular text-lg font-bold leading-tight">{pricePerUnit(r.price, r.unit)}</p>
            <StatusBadges row={r} />
            <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
              <dt className="text-muted">Мин. заказ</dt>
              <dd className="tabular text-right">{quantity(r.minOrderQuantity, r.unit)}</dd>
              <dt className="text-muted">Доступно</dt>
              <dd className="tabular text-right">{quantity(r.availableQuantity, r.unit)}</dd>
              <dt className="flex items-center gap-1 text-muted">
                <Truck className="size-3" /> Доставка
              </dt>
              <dd className="text-right">
                {Number(r.deliveryCost) > 0 ? uzs(r.deliveryCost) : 'Бесплатно'} · {r.estimatedDeliveryDays} дн
              </dd>
              <dt className="text-muted">Обновлено</dt>
              <dd className="text-right">{relativeTime(r.lastUpdated)}</dd>
            </dl>
            <div className="mt-auto pt-1">
              <AddButton row={r} />
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}

function BoardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Загрузка">
      {Array.from({ length: 6 }, (_, i) => (
        <Card key={i} className="space-y-2 p-3">
          <div className="flex gap-3">
            <Skeleton className="size-10" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-9 w-full" />
        </Card>
      ))}
    </div>
  );
}

function SavedObservations() {
  const [open, setOpen] = useState(false);
  const q = useQuery({
    queryKey: ['photo-price', 'observations'],
    queryFn: pricesApi.observations,
    enabled: open,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  const notAvailable = q.error instanceof ApiError && q.error.status === 404;

  return (
    <section className="mt-6" aria-labelledby="saved-prices-title">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="saved-prices-body"
        className="flex w-full items-center justify-between rounded-xl border border-line bg-surface px-4 py-3 text-left"
      >
        <span>
          <span id="saved-prices-title" className="block font-semibold">
            Цены с рынков и ваши сохранённые
          </span>
          <span className="block text-xs text-muted">Ценники с базаров и ваши наблюдения, не предложения поставщиков</span>
        </span>
        <ChevronDown className={clsx('size-5 text-muted transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div id="saved-prices-body" className="mt-2">
          {q.isPending ? (
            <Card className="space-y-2 p-3" aria-busy="true" aria-label="Загрузка">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </Card>
          ) : notAvailable || (q.isSuccess && q.data.length === 0) ? (
            <EmptyState title="Пока нет сохранённых цен" text="Сфотографируйте ценник — цена появится здесь." />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : (
            <Card>
              <ul className="divide-y divide-line">
                {q.data!.map((o) => (
                  <li key={o.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0">
                      {o.productId ? (
                        <Link to={`/products/${o.productId}`} className="font-medium hover:text-primary">
                          {o.productName}
                        </Link>
                      ) : (
                        <p className="font-medium">{o.productName}</p>
                      )}
                      <p className="text-[11px] text-muted">
                        {[o.source === 'photo' ? 'по фото' : o.source === 'market' ? 'ценник на рынке' : 'вручную', o.note].filter(Boolean).join(' · ')} · {relativeTime(o.observedAt)}
                      </p>
                    </div>
                    <p className="tabular shrink-0 font-semibold">
                      {o.currency === 'UZS' ? pricePerUnit(o.price, o.unit) : `${o.price} ${o.currency}/${unitLabel(o.unit)}`}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </section>
  );
}
