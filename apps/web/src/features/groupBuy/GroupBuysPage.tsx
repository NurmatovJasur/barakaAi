import { useQuery } from '@tanstack/react-query';
import { Handshake, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, ErrorState } from '../../components/ui';
import { groupBuyApi, groupBuyKeys, NO_PAYMENT_NOTE } from './api';
import { GroupBuyCard, GroupBuyCardSkeleton } from './GroupBuyParts';

export function GroupBuysPage() {
  const q = useQuery({ queryKey: groupBuyKeys.list(), queryFn: groupBuyApi.list });
  const items = q.data ?? [];
  const active = items.filter((g) => g.status !== 'closed');
  const closed = items.filter((g) => g.status === 'closed');

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Совместные закупки</h1>
      <p className="mb-3 text-sm text-muted">Объединяйтесь с другими магазинами, чтобы получить оптовую цену</p>

      <ol className="mb-4 grid gap-2 text-sm sm:grid-cols-3" aria-label="Как это работает">
        {[
          'Выберите закупку и укажите свою долю',
          'Магазины вместе набирают нужный объём',
          'Поставщик связывается с участниками и подтверждает условия',
        ].map((t, i) => (
          <li key={t} className="flex items-start gap-2 rounded-xl bg-primary-soft/60 p-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
              {i + 1}
            </span>
            <span>{t}</span>
          </li>
        ))}
      </ol>

      <p className="mb-4 flex items-start gap-2 rounded-xl border border-line bg-surface-2 p-3 text-xs text-muted">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {NO_PAYMENT_NOTE}
      </p>

      {q.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Загрузка">
          {Array.from({ length: 3 }, (_, i) => (
            <GroupBuyCardSkeleton key={i} />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Handshake className="size-6" />}
          title="Пока нет совместных закупок"
          text="Загляните позже — новые закупки появляются, когда поставщики предлагают оптовые условия."
          action={
            <Link to="/catalog">
              <Button>Перейти в каталог</Button>
            </Link>
          }
        />
      ) : (
        <>
          {active.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {active.map((g) => (
                <GroupBuyCard key={g.id} g={g} />
              ))}
            </div>
          ) : (
            <EmptyState icon={<Handshake className="size-6" />} title="Сейчас нет открытых закупок" />
          )}
          {closed.length > 0 && (
            <section className="mt-6" aria-labelledby="gb-closed">
              <h2 id="gb-closed" className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">
                Недавно завершённые
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {closed.map((g) => (
                  <GroupBuyCard key={g.id} g={g} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
