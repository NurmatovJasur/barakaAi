import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Info, Lightbulb, Send, Truck } from 'lucide-react';
import { SupplierRequestDialog } from '../../components/SupplierRequestDialog';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { ScenarioKind, ScenarioResultDto, SupplierGroupDto } from '@smp/shared';
import { api, errorMessage } from '../../services/api';
import { useMainButton } from '../../hooks/useTelegramButtons';
import { haptic } from '../../lib/telegram';
import { toast } from '../../stores/toast';
import { Badge, Button, Card, ConfirmDialog, DemoBadge, EmptyState, ErrorState, SectionTitle, Skeleton } from '../../components/ui';
import { quantity, uzs } from '../../utils/format';
import { FlowSteps } from '../../components/FlowSteps';

/** Plain names for the scenario tabs */
const SHORT: Record<ScenarioKind, string> = {
  SINGLE: 'Всё у одного',
  BALANCED_2: 'Макс. 2 поставщика',
  BALANCED_3: 'Макс. 3 поставщика',
  MULTI: 'Самый дешёвый',
};
const ORDER: ScenarioKind[] = ['MULTI', 'BALANCED_2', 'BALANCED_3', 'SINGLE'];

export function OptimizationPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const run = useQuery({ queryKey: ['run', id], queryFn: () => api.optimizer.get(id) });
  const [selected, setSelected] = useState<ScenarioKind | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [showWarnings, setShowWarnings] = useState(false);

  useEffect(() => {
    if (run.data && !selected) setSelected(run.data.recommended ?? 'MULTI');
  }, [run.data, selected]);

  const scenario = run.data?.scenarios.find((s) => s.kind === selected) ?? null;
  const saved = run.data?.savedPurchaseId ?? null;

  const save = useMutation({
    mutationFn: () => api.optimizer.save(id, selected!),
    onSuccess: (p) => {
      haptic.success();
      toast.success('План закупки сохранён');
      setConfirm(false);
      qc.invalidateQueries({ queryKey: ['run', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['purchases'] });
      navigate(`/purchases/${p.id}`);
    },
    onError: (e) => {
      haptic.error();
      toast.error(errorMessage(e));
    },
  });

  const canSave = Boolean(scenario?.feasible && !saved);
  const native = useMainButton({
    text: saved ? 'Открыть сохранённую закупку' : 'Сохранить план закупки',
    onClick: () => (saved ? navigate(`/purchases/${saved}`) : canSave && setConfirm(true)),
    visible: Boolean(scenario?.feasible || saved),
    disabled: !saved && !canSave,
    loading: save.isPending,
  });

  if (run.isPending) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-10" />
        <Skeleton className="h-32" />
        <Skeleton className="h-48" />
      </div>
    );
  }
  if (run.isError) return <ErrorState error={run.error} onRetry={() => run.refetch()} />;
  const r = run.data;
  const excluded = r.warnings.filter((w) => w.code.startsWith('OFFER_EXCLUDED_'));
  const important = r.warnings.filter((w) => !w.code.startsWith('OFFER_EXCLUDED_'));

  return (
    <div>
      <FlowSteps current={3} />
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Лучший план закупки</h1>
        <DemoBadge />
      </div>

      <StatusBanner status={r.optimizationStatus} />
      {r.optimizationStatus !== 'INFEASIBLE' && <ABCompare scenarios={r.scenarios} recommended={r.recommended} />}

      {r.optimizationStatus === 'INFEASIBLE' ? (
        <>
          <EmptyState
            icon={<AlertTriangle className="size-6" />}
            title="Допустимый план не найден"
            text="Ни одна комбинация поставщиков не может выполнить корзину с учётом остатков, минимальных объёмов и зон доставки."
            action={
              <Link to="/basket">
                <Button>Изменить корзину</Button>
              </Link>
            }
          />
          <Warnings items={[...important, ...excluded]} />
        </>
      ) : (
        <>
          <div role="tablist" className="scrollbar-none -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4">
            {ORDER.map((k) => {
              const s = r.scenarios.find((x) => x.kind === k)!;
              return (
                <button
                  key={k}
                  role="tab"
                  aria-selected={selected === k}
                  onClick={() => {
                    haptic.select();
                    setSelected(k);
                  }}
                  className={clsx(
                    'shrink-0 rounded-xl border px-3 py-2 text-left',
                    selected === k ? 'border-primary bg-primary-soft' : 'border-line bg-surface',
                    !s.feasible && 'opacity-50',
                  )}
                >
                  <p className="flex items-center gap-1 text-xs font-medium text-muted">
                    {SHORT[k]}
                    {r.recommended === k && <CheckCircle2 className="size-3.5 text-success" />}
                  </p>
                  <p className="tabular text-sm font-semibold">{s.feasible ? uzs(s.totalCost) : 'невозможно'}</p>
                </button>
              );
            })}
          </div>

          {scenario && <ScenarioView s={scenario} recommended={r.recommended === scenario.kind} />}

          {r.explanation.length > 0 && (
            <>
              <SectionTitle>Почему так</SectionTitle>
              <Card className="space-y-2 p-3 text-sm">
                {r.explanation.map((line, i) => (
                  <p key={i} className="flex gap-2">
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-primary" />
                    {line}
                  </p>
                ))}
                <Link to={`/assistant?run=${r.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                  Спросить помощника об этом расчёте <ChevronRight className="size-3" />
                </Link>
              </Card>
            </>
          )}

          {important.length > 0 && <Warnings items={important} />}
          {excluded.length > 0 && (
            <div className="mt-3">
              <button onClick={() => setShowWarnings((v) => !v)} className="flex items-center gap-1 text-xs font-medium text-muted">
                <ChevronDown className={clsx('size-4 transition', showWarnings && 'rotate-180')} />
                Исключённые предложения ({excluded.length})
              </button>
              {showWarnings && <Warnings items={excluded} compact />}
            </div>
          )}

          {!native && (scenario?.feasible || saved) && (
            <div className="sticky bottom-[calc(76px+var(--safe-bottom))] z-20 mt-4">
              {saved ? (
                <Button size="lg" variant="secondary" className="w-full" onClick={() => navigate(`/purchases/${saved}`)}>
                  Открыть сохранённую закупку
                </Button>
              ) : (
                <Button size="lg" className="w-full shadow-lg" onClick={() => setConfirm(true)} disabled={!canSave}>
                  Сохранить план закупки
                </Button>
              )}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirm}
        title="Сохранить план закупки?"
        text={
          scenario && (
            <>
              Сценарий «{scenario.title}» на сумму <b className="text-ink">{uzs(scenario.totalCost)}</b>, поставщиков: {scenario.supplierCount}.
              Оплата в приложении не производится — свяжитесь с поставщиками по контактам.
            </>
          )
        }
        confirmText="Сохранить"
        loading={save.isPending}
        onConfirm={() => save.mutate()}
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}

/** A: everything from one supplier vs B: the recommended split. Numbers come only from the calculation. */
function ABCompare({ scenarios, recommended }: { scenarios: ScenarioResultDto[]; recommended: ScenarioKind | null }) {
  const a = scenarios.find((x) => x.kind === 'SINGLE');
  const b = scenarios.find((x) => x.kind === recommended) ?? scenarios.find((x) => x.kind === 'MULTI');
  if (!b?.feasible) return null;
  const bTotal = Number(b.totalCost);
  const aTotal = a?.feasible ? Number(a.totalCost) : null;
  const max = Math.max(bTotal, aTotal ?? 0);
  const diff = aTotal != null ? aTotal - bTotal : null;
  const bar = (v: number, cls: string) => (
    <div className="mt-2 h-2.5 rounded-full bg-surface-2">
      <div className={clsx('h-2.5 rounded-full', cls)} style={{ width: `${Math.max(6, (v / max) * 100)}%` }} />
    </div>
  );
  return (
    <section aria-label="Сравнение сценариев" className="mt-3 grid gap-2 sm:grid-cols-2">
      <Card className="p-4">
        <p className="text-xs font-semibold text-muted uppercase">A · Всё у одного поставщика</p>
        {a?.feasible ? (
          <>
            <p className="tabular mt-1 text-2xl font-bold">{uzs(a.totalCost)}</p>
            <p className="text-xs text-muted">{a.suppliers[0]?.supplierName} · с доставкой</p>
            {bar(aTotal!, 'bg-muted')}
          </>
        ) : (
          <p className="mt-1 text-sm text-muted">Ни один поставщик не может привезти всю корзину целиком.</p>
        )}
      </Card>
      <Card className="border-success p-4">
        <p className="text-xs font-semibold text-success uppercase">B · Оптимальный план BarakaAI</p>
        <p className="tabular mt-1 text-2xl font-bold">{uzs(b.totalCost)}</p>
        <p className="text-xs text-muted">
          {b.supplierCount} {b.supplierCount === 1 ? 'поставщик' : b.supplierCount < 5 ? 'поставщика' : 'поставщиков'} · с доставкой
        </p>
        {bar(bTotal, 'bg-success')}
      </Card>
      {diff != null && (
        <p className="text-sm sm:col-span-2">
          {diff > 0 ? (
            <>
              Разница: <b className="text-success">{uzs(diff)}</b> ({Math.round((diff / aTotal!) * 1000) / 10}%) — столько вы сэкономите по текущим ценам.
            </>
          ) : (
            'Разделять закупку невыгодно: у одного поставщика выходит столько же.'
          )}
        </p>
      )}
    </section>
  );
}

function StatusBanner({ status }: { status: string }) {
  if (status === 'OPTIMAL') {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-success-soft px-3 py-2 text-sm text-success">
        <CheckCircle2 className="size-4" /> Проверены все варианты — дешевле купить нельзя
      </div>
    );
  }
  if (status === 'FEASIBLE_LIMIT_REACHED') {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">
        <AlertTriangle className="size-4" /> Вариантов слишком много: план рабочий, но, возможно, есть чуть дешевле
      </div>
    );
  }
  return null;
}

function ScenarioView({ s, recommended }: { s: ScenarioResultDto; recommended: boolean }) {
  const [requestFor, setRequestFor] = useState<SupplierGroupDto | null>(null);
  if (!s.feasible) {
    return (
      <Card className="mt-3 flex gap-2 p-4 text-sm">
        <Info className="size-4 shrink-0 text-muted" />
        {s.message}
      </Card>
    );
  }
  const savings = s.savings == null ? null : Number(s.savings);
  return (
    <>
      <Card className="mt-3 p-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">{SHORT[s.kind]}</p>
          {recommended && <Badge tone="success">Рекомендуем</Badge>}
        </div>
        <p className="tabular mt-1 text-3xl font-semibold tracking-tight">{uzs(s.totalCost)}</p>
        <p className="mt-1 text-sm text-muted">
          Купите у {s.supplierCount === 1 ? 'одного поставщика' : `${s.supplierCount} поставщиков`} — всё вместе с доставкой.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
          <div>
            <p className="text-muted">Товары</p>
            <p className="tabular font-semibold">{uzs(s.productsCost)}</p>
          </div>
          <div>
            <p className="text-muted">Доставка</p>
            <p className="tabular font-semibold">{uzs(s.deliveryCost)}</p>
          </div>
          <div>
            <p className="text-muted">Поставщиков</p>
            <p className="font-semibold">{s.supplierCount}</p>
          </div>
        </div>
        <div className="mt-3 rounded-lg bg-surface-2 p-2.5 text-xs">
          {savings == null ? (
            <span className="text-muted">Базовая стоимость недоступна: ни один поставщик не выполняет заказ целиком.</span>
          ) : (
            <span>
              {savings > 0 ? 'Вы экономите' : savings < 0 ? 'По сравнению с покупкой у одного поставщика —' : 'Столько же, как у одного поставщика:'}{' '}
              <b className={savings > 0 ? 'text-success' : savings < 0 ? 'text-danger' : ''}>
                {savings < 0 ? `дороже на ${uzs(-savings)}` : uzs(savings)}
              </b>
              <span className="block text-muted">
                По сравнению с покупкой всего у одного поставщика ({uzs(s.baselineCost)}). Оценка по текущим ценам.
              </span>
            </span>
          )}
        </div>
      </Card>

      <SectionTitle>У кого что купить</SectionTitle>
      <div className="space-y-2">
        {s.suppliers.map((g) => (
          <Card key={g.supplierId} className="overflow-hidden">
            <Link to={`/suppliers/${g.supplierId}`} className="flex items-center gap-2 border-b border-line bg-surface-2 px-3 py-2">
              <span className="font-semibold">{g.supplierName}</span>
              <span className="ml-auto flex items-center gap-1 text-xs text-muted">
                <Truck className="size-3.5" /> {uzs(g.deliveryCost)} · {g.estimatedDeliveryDays} дн
              </span>
              <ChevronRight className="size-4 text-muted" />
            </Link>
            <table className="w-full text-sm">
              <tbody className="tabular">
                {g.allocations.map((a) => (
                  <tr key={a.offerId} className="border-b border-line last:border-0">
                    <td className="px-3 py-2">{a.productName}</td>
                    <td className="text-right text-muted">{quantity(a.quantity, a.unit)}</td>
                    <td className="text-right text-xs text-muted">× {Number(a.unitPrice).toLocaleString('ru-RU')}</td>
                    <td className="px-3 text-right font-medium">{uzs(a.totalPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between px-3 py-2 text-xs">
              <button onClick={() => setRequestFor(g)} className="inline-flex items-center gap-1 rounded-md font-medium text-primary">
                <Send className="size-3.5" /> Запросить у поставщика
              </button>
              <span className="tabular">
                Итого: <b>{uzs(Number(g.productsCost) + Number(g.deliveryCost))}</b>
              </span>
            </div>
          </Card>
        ))}
      </div>
      <div className="mt-3 rounded-xl bg-primary-soft p-3 text-sm">
        <p className="font-semibold">Что дальше</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-muted">
          <li>Отправьте заказ каждому поставщику — кнопка «Запросить у поставщика».</li>
          <li>Сохраните план, чтобы видеть его в «Мои закупки» и отмечать статус.</li>
        </ol>
      </div>
      {requestFor && (
        <SupplierRequestDialog
          supplierId={requestFor.supplierId}
          supplierName={requestFor.supplierName}
          lines={requestFor.allocations}
          onClose={() => setRequestFor(null)}
        />
      )}
    </>
  );
}

function Warnings({ items, compact }: { items: { code: string; message: string }[]; compact?: boolean }) {
  if (!items.length) return null;
  return (
    <Card className={clsx('mt-3 space-y-1.5 p-3', compact ? 'text-xs' : 'text-sm')}>
      {items.map((w, i) => (
        <p key={i} className="flex gap-2 text-muted">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
          {w.message}
        </p>
      ))}
    </Card>
  );
}
