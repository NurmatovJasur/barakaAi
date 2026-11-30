import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowRight, Info, Star, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Card, DemoBadge, EmptyState, ErrorState, ListSkeleton, VerificationBadge } from '../../components/ui';
import { plural, uzs } from '../../utils/format';
import { pricesApi, type SupplierCompareRow } from './api';

const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const NO_DATA = <span className="text-muted">нет данных</span>;

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function Rating({ s }: { s: SupplierCompareRow }) {
  if (!s.rating) return NO_DATA;
  return (
    <span className="inline-flex items-center gap-1">
      <Star className="size-3.5 fill-warning text-warning" aria-hidden="true" />
      <span className="tabular font-semibold">{Number(s.rating).toFixed(1).replace('.', ',')}</span>
      <span className="text-[11px] text-muted">
        ({s.reviewCount} {plural(s.reviewCount, ['отзыв', 'отзыва', 'отзывов'])})
      </span>
    </span>
  );
}

const minOrder = (s: SupplierCompareRow) =>
  s.minOrderMin == null
    ? NO_DATA
    : s.minOrderMin === s.minOrderMax
      ? `от ${nf.format(Number(s.minOrderMin))} ед.`
      : `${nf.format(Number(s.minOrderMin))}–${nf.format(Number(s.minOrderMax))} ед.`;

const delivery = (s: SupplierCompareRow) =>
  s.deliveryCost == null ? (
    NO_DATA
  ) : (
    <>
      {Number(s.deliveryCost) > 0 ? `до ${uzs(s.deliveryCost)}` : 'Бесплатно'}
      {s.deliveryDays != null && <span className="text-muted"> · до {s.deliveryDays} дн</span>}
    </>
  );

const assortment = (s: SupplierCompareRow) => (
  <>
    <span className="font-medium">
      {s.offerCount} {plural(s.offerCount, ['товар', 'товара', 'товаров'])}
    </span>
    {s.categories.length > 0 && <p className="text-[11px] text-muted">{s.categories.join(', ')}</p>}
  </>
);

const cheapest = (s: SupplierCompareRow) =>
  s.cheapestCount > 0 ? (
    <span>
      дешевле всех по <b className="tabular">{s.cheapestCount}</b> {plural(s.cheapestCount, ['товару', 'товарам', 'товарам'])}
    </span>
  ) : (
    <span className="text-muted">нет самых низких цен</span>
  );

export function SuppliersComparePage() {
  const q = useQuery({ queryKey: ['prices', 'suppliers-summary'], queryFn: pricesApi.suppliersSummary });
  const rows = q.data ?? [];
  const leaderId = rows.reduce<SupplierCompareRow | null>(
    (best, s) => (s.cheapestCount > 0 && (!best || s.cheapestCount > best.cheapestCount) ? s : best),
    null,
  )?.id;
  const anyDemo = rows.some((s) => s.isDemo);

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">Сравнение поставщиков</h1>
        {(anyDemo || q.isPending) && <DemoBadge />}
      </div>
      <p className="mb-3 text-xs text-muted">Учитываются только актуальные предложения: в наличии, не истёкшие, без ошибок в данных.</p>

      <Card className="mb-4 flex flex-col gap-3 bg-primary-soft/40 p-4 sm:flex-row sm:items-center">
        <Info className="size-5 shrink-0 text-primary" aria-hidden="true" />
        <p className="flex-1 text-sm">
          Сравниваем полную стоимость: товары + доставка + сборы (дополнительных сборов в данных нет). Точное
          распределение по вашей корзине считает «Оптимизировать закупку».
        </p>
        <Link
          to="/compare"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white"
        >
          Сравнить мою корзину <ArrowRight className="size-4" />
        </Link>
      </Card>

      {q.isPending ? (
        <ListSkeleton rows={5} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title="Нет активных поставщиков" />
      ) : (
        <>
          {/* Desktop / tablet: table */}
          <Card className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[900px] text-sm">
              <caption className="sr-only">Сравнение поставщиков</caption>
              <thead className="bg-surface-2 text-left text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">Поставщик</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Ассортимент</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Рейтинг</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Мин. заказ</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Доставка</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Условия оплаты</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Проверка</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Цены</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className={clsx('border-t border-line align-top', s.id === leaderId && 'bg-primary-soft/40')}>
                    <th scope="row" className="px-3 py-2.5 text-left font-normal">
                      <div className="flex items-center gap-2">
                        <Avatar name={s.companyName} />
                        <div className="min-w-0">
                          <Link to={`/suppliers/${s.id}`} className="font-medium hover:text-primary">
                            {s.companyName}
                          </Link>
                          <p className="text-[11px] text-muted">{s.district}</p>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {s.id === leaderId && <LeaderBadge />}
                            {s.isDemo && <DemoBadge />}
                          </div>
                        </div>
                      </div>
                    </th>
                    <td className="px-3 py-2.5">{assortment(s)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <Rating s={s} />
                    </td>
                    <td className="tabular px-3 py-2.5 whitespace-nowrap">{minOrder(s)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{delivery(s)}</td>
                    <td className="px-3 py-2.5">{s.paymentTerms ?? NO_DATA}</td>
                    <td className="px-3 py-2.5">
                      <VerificationBadge status={s.verificationStatus} />
                    </td>
                    <td className="px-3 py-2.5">{cheapest(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Mobile: cards */}
          <ul className="space-y-3 md:hidden">
            {rows.map((s) => (
              <li key={s.id}>
                <Card className={clsx('p-3', s.id === leaderId && 'border-primary')}>
                  <div className="flex items-center gap-2">
                    <Avatar name={s.companyName} />
                    <div className="min-w-0 flex-1">
                      <Link to={`/suppliers/${s.id}`} className="font-medium hover:text-primary">
                        {s.companyName}
                      </Link>
                      <p className="text-[11px] text-muted">{s.district}</p>
                    </div>
                    <VerificationBadge status={s.verificationStatus} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {s.id === leaderId && <LeaderBadge />}
                    {s.isDemo && <DemoBadge />}
                  </div>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
                    <dt className="text-muted">Ассортимент</dt>
                    <dd>{assortment(s)}</dd>
                    <dt className="text-muted">Рейтинг</dt>
                    <dd>
                      <Rating s={s} />
                    </dd>
                    <dt className="text-muted">Мин. заказ</dt>
                    <dd className="tabular">{minOrder(s)}</dd>
                    <dt className="text-muted">Доставка</dt>
                    <dd>{delivery(s)}</dd>
                    <dt className="text-muted">Оплата</dt>
                    <dd>{s.paymentTerms ?? NO_DATA}</dd>
                    <dt className="text-muted">Цены</dt>
                    <dd>{cheapest(s)}</dd>
                  </dl>
                </Card>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-muted">
            Мин. заказ указан в единицах товара (кг, л, шт…) — у разных товаров единицы разные.
          </p>
        </>
      )}
    </div>
  );
}

function LeaderBadge() {
  return (
    <Badge tone="primary">
      <Trophy className="size-3" aria-hidden="true" /> Больше всего лучших цен
    </Badge>
  );
}
