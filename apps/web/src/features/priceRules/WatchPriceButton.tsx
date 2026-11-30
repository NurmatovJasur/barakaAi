import { BellPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Unit } from '@smp/shared';
import { Button } from '../../components/ui';
import { errorMessage } from '../../services/api';
import { toast } from '../../stores/toast';
import { pricePerUnit, unitLabel } from '../../utils/format';
import { defaultTarget, parseTargetPrice, usePriceRuleMutations } from './api';

/**
 * "Следить за ценой" — creates a price-drop rule for one product (any supplier).
 * Default target is 5% below the current minimum price.
 */
export function WatchPriceButton({
  productId,
  productName,
  unit,
  currentMinPrice,
  className,
}: {
  productId: string;
  productName: string;
  unit: Unit;
  currentMinPrice: string | number | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" className={className} onClick={() => setOpen(true)}>
        <BellPlus className="size-4" /> Следить за ценой
      </Button>
      {open && (
        <WatchPriceDialog
          productId={productId}
          productName={productName}
          unit={unit}
          currentMinPrice={currentMinPrice}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function WatchPriceDialog({
  productId,
  productName,
  unit,
  currentMinPrice,
  onClose,
}: {
  productId: string;
  productName: string;
  unit: Unit;
  currentMinPrice: string | number | null;
  onClose: () => void;
}) {
  const [raw, setRaw] = useState(defaultTarget(currentMinPrice));
  const [touched, setTouched] = useState(false);
  const { value, error } = parseTargetPrice(raw);
  const { create } = usePriceRuleMutations();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = () => {
    setTouched(true);
    if (value == null) return;
    create.mutate(
      { productId, supplierId: null, targetPrice: value },
      {
        onSuccess: () => {
          toast.success(`Уведомление создано: «${productName}» до ${pricePerUnit(value, unit)}`);
          onClose();
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  };

  const showError = touched && error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="watch-price-title"
        className="w-full max-w-md rounded-t-2xl bg-surface p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="watch-price-title" className="text-lg font-semibold">
          Следить за ценой
        </h3>
        <p className="text-sm text-muted">{productName} · все поставщики</p>

        <label className="mt-4 block text-sm font-medium" htmlFor="watch-price-target">
          Уведомить, когда цена будет не выше
        </label>
        <div className="relative mt-1">
          <input
            id="watch-price-target"
            autoFocus
            inputMode="decimal"
            aria-invalid={!!showError}
            aria-describedby="watch-price-hint"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            onBlur={() => setTouched(true)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            className={`tabular h-12 w-full rounded-xl border bg-surface-2 pr-20 pl-4 text-xl font-semibold outline-none focus:border-primary ${showError ? 'border-danger' : 'border-line'}`}
          />
          <span className="absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted">
            сум/{unitLabel(unit)}
          </span>
        </div>
        <p id="watch-price-hint" className="mt-1 text-xs text-muted">
          {currentMinPrice != null
            ? `Сейчас от ${pricePerUnit(currentMinPrice, unit)} · по умолчанию на 5% ниже`
            : 'Сейчас нет актуальных предложений'}
        </p>
        {showError && <p className="mt-1 text-xs text-danger">{error}</p>}
        <p className="mt-3 text-[11px] text-muted">
          Проверка выполняется при нажатии «Проверить сейчас» и при обновлении цен. Фоновых
          push-уведомлений пока нет.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button onClick={submit} loading={create.isPending}>
            Создать
          </Button>
        </div>
      </div>
    </div>
  );
}
