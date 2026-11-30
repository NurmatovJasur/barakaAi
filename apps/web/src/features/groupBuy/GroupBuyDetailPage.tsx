import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, Info, Package, PiggyBank, Users } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, ConfirmDialog, DemoBadge, ErrorState, Skeleton } from '../../components/ui';
import { ProductIcon } from '../../components/ProductIcon';
import { errorMessage } from '../../services/api';
import { toast } from '../../stores/toast';
import { date, quantity, shortDate, unitLabel, uzs } from '../../utils/format';
import { groupBuyApi, groupBuyKeys, NO_PAYMENT_NOTE, timeLeft, type GroupBuyDetail } from './api';
import { GroupBuyProgress, PriceCompare, StatusBadge } from './GroupBuyParts';

const MAX_SHARE = 100_000;

function validateShare(raw: string, g: GroupBuyDetail): string | null {
  const s = raw.replace(',', '.').trim();
  if (s === '') return 'Введите количество';
  const n = Number(s);
  if (!Number.isFinite(n)) return 'Введите число';
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return 'Не более 3 знаков после запятой';
  if (n < Number(g.minShare)) return `Минимальная доля — ${quantity(g.minShare, g.unit)}`;
  if (n > MAX_SHARE) return `Максимум ${MAX_SHARE.toLocaleString('ru-RU')} ${unitLabel(g.unit)}`;
  const others = Number(g.collectedQuantity) - Number(g.myQuantity ?? 0);
  const left = Math.max(0, Number(g.maxTotalQuantity) - others);
  if (n > left + 1e-9) return `Доступно не более ${quantity(Math.floor(left * 1000) / 1000, g.unit)}`;
  return null;
}

export function GroupBuyDetailPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: groupBuyKeys.detail(id), queryFn: () => groupBuyApi.get(id), enabled: !!id });
  const g = q.data;

  const [raw, setRaw] = useState('');
  const [touched, setTouched] = useState(false);
  const [confirm, setConfirm] = useState<'join' | 'leave' | null>(null);
  const inputId = useId();
  const errId = useId();

  // Prefill with own share, otherwise the minimum share
  useEffect(() => {
    if (g) setRaw(String(Number(g.myQuantity ?? g.minShare)));
  }, [g?.id, g?.myQuantity]); // eslint-disable-line react-hooks/exhaustive-deps

  const onDone = (data: GroupBuyDetail) => {
    qc.setQueryData(groupBuyKeys.detail(id), data);
    qc.invalidateQueries({ queryKey: groupBuyKeys.list() });
    setConfirm(null);
  };
  const join = useMutation({
    mutationFn: (n: number) => groupBuyApi.join(id, n),
    onSuccess: (data, n) => {
      const wasMember = !!g?.myQuantity;
      onDone(data);
      toast.success(wasMember ? 'Доля изменена' : `Заявка на ${quantity(n, data.unit)} принята`);
    },
    onError: (e) => {
      setConfirm(null);
      toast.error(errorMessage(e));
    },
  });
  const leave = useMutation({
    mutationFn: () => groupBuyApi.leave(id),
    onSuccess: (data) => {
      onDone(data);
      toast.info('Вы вышли из совместной закупки');
    },
    onError: (e) => {
      setConfirm(null);
      toast.error(errorMessage(e));
    },
  });

  if (q.isPending) return <DetailSkeleton />;
  if (q.isError || !g) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  const closed = g.status === 'closed';
  const error = validateShare(raw, g);
  const n = error ? 0 : Number(raw.replace(',', '.'));
  const saving = n * Number(g.savingPerUnit);
  const isMember = g.myQuantity != null;
  const unchanged = isMember && n === Number(g.myQuantity);

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/group-buying" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-primary">
        <ArrowLeft className="size-4" aria-hidden /> Все совместные закупки
      </Link>

      <Card className="p-4">
        <div className="flex gap-4">
          <ProductIcon category={g.categorySlug} imageUrl={g.imageUrl} size="lg" alt={g.productName} />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap gap-1">
              <StatusBadge g={g} />
              {g.isDemo && <DemoBadge />}
              {isMember && <Badge tone="primary">Вы участвуете</Badge>}
            </div>
            <h1 className="text-xl font-bold leading-tight">{g.title}</h1>
            <p className="mt-0.5 text-sm text-muted">
              Поставщик:{' '}
              <Link to={`/suppliers/${g.supplierId}`} className="text-primary hover:underline">
                {g.supplierName}
              </Link>
            </p>
          </div>
        </div>
        {g.description && <p className="mt-3 text-sm">{g.description}</p>}

        <div className="mt-4">
          <p className="text-xs text-muted">Оптовая цена при наборе объёма · обычная цена этого поставщика</p>
          <PriceCompare g={g} size="lg" />
          <p className="mt-0.5 text-xs text-success">
            Экономия {uzs(g.savingPerUnit)} на каждом {unitLabel(g.unit)}
          </p>
        </div>

        <div className="mt-4">
          <GroupBuyProgress g={g} />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Term icon={<Users className="size-4" />} label="Участников" value={String(g.participantsCount)} />
          <Term icon={<Package className="size-4" />} label="Мин. доля" value={quantity(g.minShare, g.unit)} />
          <Term icon={<CalendarClock className="size-4" />} label="Сбор до" value={date(g.deadline)} />
          <Term icon={<CalendarClock className="size-4" />} label="Срок" value={timeLeft(g.deadline)} />
        </dl>
        {g.isDemo && (
          <p className="mt-3 text-xs text-muted">
            Условия демонстрационные: цены рассчитаны из демо-предложений поставщика.
          </p>
        )}
      </Card>

      {!closed && (
        <Card className="mt-3 p-4">
          <h2 className="font-semibold">{isMember ? 'Ваша доля' : 'Присоединиться к закупке'}</h2>
          {isMember && (
            <p className="mt-0.5 text-sm text-muted">Сейчас: {quantity(g.myQuantity!, g.unit)}</p>
          )}
          <form
            className="mt-3"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setTouched(true);
              if (!error && !unchanged) setConfirm('join');
            }}
          >
            <label htmlFor={inputId} className="mb-1 block text-sm font-medium">
              Количество, {unitLabel(g.unit)}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <input
                  id={inputId}
                  inputMode="decimal"
                  autoComplete="off"
                  value={raw}
                  onChange={(e) => setRaw(e.target.value)}
                  onBlur={() => setTouched(true)}
                  aria-invalid={touched && !!error}
                  aria-describedby={errId}
                  className="h-11 w-full rounded-lg border border-line bg-surface px-3 pr-12 text-base outline-none focus:border-primary aria-[invalid=true]:border-danger"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">
                  {unitLabel(g.unit)}
                </span>
              </div>
              <Button type="submit" size="lg" disabled={!!error || unchanged} loading={join.isPending}>
                {isMember ? 'Изменить долю' : 'Присоединиться'}
              </Button>
            </div>
            <p id={errId} className="mt-1 min-h-4 text-xs" aria-live="polite">
              {touched && error ? (
                <span className="text-danger">{error}</span>
              ) : (
                <span className="text-muted">Минимум {quantity(g.minShare, g.unit)}</span>
              )}
            </p>
          </form>

          <div className="mt-2 flex items-center gap-3 rounded-xl bg-success-soft p-3" aria-live="polite">
            <PiggyBank className="size-6 shrink-0 text-success" aria-hidden />
            <div>
              <p className="text-xs text-muted">Ориентировочная экономия на вашей доле</p>
              <p className="tabular text-lg font-bold text-success">{error ? '—' : uzs(saving)}</p>
              {!error && (
                <p className="text-xs text-muted">
                  {quantity(n, g.unit)} × {uzs(g.savingPerUnit)} · к оплате ориентировочно {uzs(n * Number(g.wholesalePrice))}
                </p>
              )}
            </div>
          </div>

          {isMember && (
            <Button variant="danger" className="mt-3 w-full" onClick={() => setConfirm('leave')} loading={leave.isPending}>
              Выйти из закупки
            </Button>
          )}
        </Card>
      )}

      <p className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-surface-2 p-3 text-xs text-muted">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {NO_PAYMENT_NOTE}
      </p>

      <section className="mt-4" aria-labelledby="gb-participants">
        <h2 id="gb-participants" className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">
          Участники · {g.participantsCount}
        </h2>
        {g.participants.length === 0 ? (
          <Card className="p-4 text-center text-sm text-muted">Станьте первым участником.</Card>
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {g.participants.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className={p.isMe ? 'font-semibold text-primary' : 'truncate'}>{p.businessName}</p>
                    <p className="text-xs text-muted">с {shortDate(p.joinedAt)}</p>
                  </div>
                  <span className="tabular font-medium">{quantity(p.quantity, g.unit)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <ConfirmDialog
        open={confirm === 'join'}
        title={isMember ? 'Изменить долю?' : 'Присоединиться к закупке?'}
        text={
          <>
            <p>
              Ваша доля: <b>{quantity(n, g.unit)}</b> по {uzs(g.wholesalePrice)}/{unitLabel(g.unit)}. Ориентировочная
              экономия — {uzs(saving)}.
            </p>
            <p className="mt-2">{NO_PAYMENT_NOTE}</p>
          </>
        }
        confirmText={isMember ? 'Сохранить' : 'Присоединиться'}
        loading={join.isPending}
        onConfirm={() => join.mutate(n)}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'leave'}
        title="Выйти из закупки?"
        text={`Ваша доля ${quantity(g.myQuantity ?? 0, g.unit)} будет удалена. Вернуться можно, пока идёт сбор.`}
        confirmText="Выйти"
        danger
        loading={leave.isPending}
        onConfirm={() => leave.mutate()}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

function Term({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface-2 p-2.5">
      <dt className="flex items-center gap-1 text-xs text-muted">
        <span aria-hidden>{icon}</span>
        {label}
      </dt>
      <dd className="mt-0.5 font-semibold">{value}</dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-3" aria-busy="true" aria-label="Загрузка">
      <Skeleton className="h-4 w-40" />
      <Card className="space-y-3 p-4">
        <div className="flex gap-4">
          <Skeleton className="size-20 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-6 w-3/4" />
          </div>
        </div>
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-2.5 w-full" />
        <Skeleton className="h-16 w-full" />
      </Card>
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}

