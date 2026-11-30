import { AlertTriangle, Columns3, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TASHKENT_DISTRICTS } from '@smp/shared';
import { useBasket, useBasketMutations } from '../../hooks/useBasket';
import { useMainButton } from '../../hooks/useTelegramButtons';
import { useOptimize } from '../../hooks/useOptimize';
import { useAuth } from '../../stores/auth';
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, ListSkeleton } from '../../components/ui';
import { QuantityInput } from '../../components/QuantityInput';
import { FlowSteps } from '../../components/FlowSteps';
import { pricePerUnit, uzs } from '../../utils/format';

export function BasketPage() {
  const basket = useBasket();
  const { update, remove, clear } = useBasketMutations();
  const user = useAuth((s) => s.user);
  const [district, setDistrict] = useState(user?.business?.district ?? '');
  const [confirmClear, setConfirmClear] = useState(false);

  const items = basket.data?.items ?? [];
  const unavailable = items.filter((i) => i.offerCount === 0);

  const optimize = useOptimize();
  const runOptimize = () => optimize.mutate({ items, district });

  const canOptimize = items.length > 0 && !optimize.isPending;
  const native = useMainButton({
    text: 'Подобрать лучшую цену',
    onClick: () => canOptimize && runOptimize(),
    visible: items.length > 0,
    disabled: !canOptimize,
    loading: optimize.isPending,
  });

  if (basket.isPending) return <ListSkeleton rows={4} />;
  if (basket.isError) return <ErrorState error={basket.error} onRetry={() => basket.refetch()} />;

  if (items.length === 0) {
    return (
      <EmptyState
        title="Корзина закупки пуста"
        text="Добавьте товары из каталога и укажите количество — система подберёт выгодное распределение между поставщиками."
        action={
          <Link to="/catalog">
            <Button>Перейти в каталог</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div>
      <FlowSteps current={1} />
      <div className="mb-1 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Моя закупка</h1>
        <div className="flex items-center gap-1">
          <Link to="/compare" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-primary">
            <Columns3 className="size-4" /> Сравнить
          </Link>
          <Button variant="ghost" size="sm" aria-label="Очистить закупку" title="Очистить закупку" onClick={() => setConfirmClear(true)}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>
      <p className="mb-3 text-sm text-muted">Укажите, сколько нужно каждого товара. Затем BarakaAI подберёт, у кого выгоднее купить.</p>

      <div className="space-y-2">
        {items.map((i) => (
          <Card key={i.id} className="p-3">
            <div className="flex items-start justify-between gap-2">
              <Link to={`/products/${i.productId}`} className="min-w-0">
                <p className="truncate font-medium">{i.productName}</p>
                <p className="text-xs text-muted">
                  {i.minPrice ? `от ${pricePerUnit(i.minPrice, i.unit)} · ${i.offerCount} предл.` : 'нет доступных предложений'}
                </p>
              </Link>
              <button aria-label={`Удалить ${i.productName}`} onClick={() => remove.mutate(i.id)} className="p-1 text-muted">
                <Trash2 className="size-4" />
              </button>
            </div>
            <div className="mt-2 flex items-end justify-between">
              <QuantityInput
                value={Number(i.quantity)}
                unit={i.unit}
                step={i.unit === 'PCS' ? 30 : 5}
                label={`Количество ${i.productName}`}
                onCommit={(q) => update.mutate({ id: i.id, quantity: q })}
              />
              <span className="tabular text-sm font-semibold">{i.estimatedCost ? `≈ ${uzs(i.estimatedCost)}` : '—'}</span>
            </div>
          </Card>
        ))}
      </div>

      {unavailable.length > 0 && (
        <div className="mt-3 flex gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning">
          <AlertTriangle className="size-4 shrink-0" />
          Для {unavailable.map((u) => u.productName).join(', ')} нет доступных предложений — оптимизация не найдёт допустимый план.
        </div>
      )}

      <Card className="mt-3 p-3">
        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted">Район доставки</span>
          <select
            aria-label="Район доставки"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="rounded-lg border border-line bg-surface px-2 py-1.5 text-sm"
          >
            <option value="">Не указан</option>
            {TASHKENT_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
          <span className="text-sm text-muted">Примерно, по самым низким ценам</span>
          <span className="tabular text-lg font-semibold">{uzs(basket.data.estimatedTotal)}</span>
        </div>
        <p className="mt-1 text-[11px] text-muted">
          Точную сумму с доставкой и выбором поставщиков покажет следующий шаг — «Подобрать лучшую цену».
        </p>
      </Card>

      {!native && (
        <div className="sticky bottom-[calc(76px+var(--safe-bottom))] z-20 mt-4">
          <Button size="lg" className="w-full shadow-lg" onClick={runOptimize} disabled={!canOptimize} loading={optimize.isPending}>
            <Sparkles className="size-5" /> Подобрать лучшую цену
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="Очистить корзину?"
        text="Все товары будут удалены из закупки."
        confirmText="Очистить"
        danger
        loading={clear.isPending}
        onConfirm={() => clear.mutate(undefined, { onSuccess: () => setConfirmClear(false) })}
        onClose={() => setConfirmClear(false)}
      />
    </div>
  );
}
