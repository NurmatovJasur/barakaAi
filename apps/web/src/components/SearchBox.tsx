import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { ProductIcon } from './ProductIcon';
import { pricePerUnit } from '../utils/format';

/** Main search with product suggestions. Enter opens the catalog with results, a suggestion opens the product. */
export function SearchBox({ className }: { className?: string }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [value, setValue] = useState(params.get('q') ?? '');
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setTerm(value.trim()), 200);
    return () => clearTimeout(t);
  }, [value]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => !boxRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const q = useQuery({
    queryKey: ['search', term],
    queryFn: () => api.products.list({ search: term, pageSize: 6 }),
    enabled: term.length >= 2,
    staleTime: 60_000,
  });
  const items = term.length >= 2 ? (q.data?.items ?? []) : [];

  const goCatalog = () => {
    setOpen(false);
    navigate(value.trim() ? `/catalog?q=${encodeURIComponent(value.trim())}` : '/catalog');
  };
  const goProduct = (id: string) => {
    setOpen(false);
    setValue('');
    navigate(`/products/${id}`);
  };

  return (
    <div ref={boxRef} className={clsx('relative', className)}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (active >= 0 && items[active]) goProduct(items[active].id);
          else goCatalog();
        }}
        className="flex h-11 items-center rounded-xl border-2 border-primary bg-surface"
      >
        <Search className="ml-3 size-5 shrink-0 text-muted" aria-hidden />
        <input
          type="search"
          role="combobox"
          aria-label="Поиск товаров"
          aria-expanded={open && items.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          value={value}
          placeholder="Найти товар: картофель, рис, масло…"
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(items.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(-1, a - 1));
            } else if (e.key === 'Escape') setOpen(false);
          }}
          className="h-full min-w-0 flex-1 bg-transparent px-2 text-sm outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <button type="button" aria-label="Очистить поиск" onClick={() => setValue('')} className="px-2 text-muted">
            <X className="size-4" />
          </button>
        )}
        <button type="submit" className="mr-1 hidden h-8 rounded-lg bg-primary px-4 text-sm font-semibold text-white sm:block">
          Найти
        </button>
      </form>

      {open && term.length >= 2 && (
        <div className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
          {q.isPending ? (
            <p className="px-4 py-3 text-sm text-muted">Ищем…</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">Ничего не найдено по «{term}»</p>
          ) : (
            <ul id={listId} role="listbox" aria-label="Подсказки">
              {items.map((p, i) => (
                <li
                  key={p.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    goProduct(p.id);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={clsx('flex cursor-pointer items-center gap-3 px-3 py-2', i === active && 'bg-surface-2')}
                >
                  <ProductIcon category={p.category.slug} size="sm" imageUrl={p.imageUrl} alt="" />
                  <span className="flex-1 text-sm">{p.name}</span>
                  <span className="tabular text-xs text-muted">{p.minPrice ? `от ${pricePerUnit(p.minPrice, p.unit)}` : 'нет предложений'}</span>
                </li>
              ))}
              <li
                role="option"
                aria-selected={false}
                onMouseDown={(e) => {
                  e.preventDefault();
                  goCatalog();
                }}
                className="cursor-pointer border-t border-line px-3 py-2 text-sm font-medium text-primary"
              >
                Все результаты по «{term}»
              </li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
