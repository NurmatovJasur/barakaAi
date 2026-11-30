import clsx from 'clsx';
import { BellRing, History, Info, RefreshCw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { OfferDto } from '@smp/shared';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DemoBadge,
  EmptyState,
  ErrorState,
  ListSkeleton,
  SectionTitle,
} from '../../components/ui';
import { errorMessage } from '../../services/api';
import { toast } from '../../stores/toast';
import { plural, pricePerUnit, relativeTime, unitLabel } from '../../utils/format';
import {
  defaultTarget,
  parseTargetPrice,
  usePriceRuleMutations,
  usePriceRules,
  usePriceTriggers,
  useProductOffers,
  useRuleProducts,
  type PriceRuleDto,
} from './api';

const NOTE =
  'Проверка выполняется при нажатии «Проверить сейчас» и при обновлении цен. Фоновых push-уведомлений пока нет.';

/** Same rules the API uses for matching: purchasable and not STALE. */
const isUsable = (o: OfferDto) =>
  o.availabilityStatus !== 'OUT_OF_STOCK' &&
  (o.dataQualityStatus === 'VALID' || o.dataQualityStatus === 'WARNING') &&
  (!o.expiresAt || new Date(o.expiresAt) > new Date()) &&
  o.freshness !== 'STALE';

const selectCls =
  'h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-primary disabled:opacity-50';

function Toggle({
  checked,
  label,
  disabled,
  onChange,
}: {
  checked: boolean;
  label: string;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx(
        'relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50',
        checked ? 'bg-primary' : 'bg-line',
      )}
    >
      <span
        className={clsx(
          'absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform',
          checked && 'translate-x-5',
        )}
      />
    </button>
  );
}

function CreateRuleForm() {
  const products = useRuleProducts();
  const [productId, setProductId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [raw, setRaw] = useState('');
  const [touched, setTouched] = useState(false);
  const offers = useProductOffers(productId || null);
  const { create } = usePriceRuleMutations();

  const product = products.data?.items.find((p) => p.id === productId) ?? null;
  const suppliers = useMemo(() => {
    const map = new Map<string, { id: string; name: string; usable: boolean }>();
    for (const o of offers.data ?? []) {
      const prev = map.get(o.supplierId);
      map.set(o.supplierId, {
        id: o.supplierId,
        name: o.supplierName,
        usable: (prev?.usable ?? false) || isUsable(o),
      });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  }, [offers.data]);

  const bestNow = useMemo(() => {
    if (!product) return null;
    const list = (offers.data ?? []).filter(
      (o) => isUsable(o) && o.unit === product.unit && (!supplierId || o.supplierId === supplierId),
    );
    if (list.length === 0) return null;
    return Math.min(...list.map((o) => Number(o.price)));
  }, [offers.data, product, supplierId]);

  const { value, error } = parseTargetPrice(raw);
  const productError = touched && !productId ? 'Выберите товар' : null;
  const priceError = touched ? error : null;

  const onProduct = (id: string) => {
    setProductId(id);
    setSupplierId('');
    const p = products.data?.items.find((x) => x.id === id);
    if (p && !raw) setRaw(defaultTarget(p.minPrice));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!productId || value == null || !product) return;
    create.mutate(
      { productId, supplierId: supplierId || null, targetPrice: value },
      {
        onSuccess: (rule) => {
          toast.success(
            rule.matchedNow
              ? `Уведомление создано — цена уже ниже цели: ${pricePerUnit(rule.currentBestPrice, rule.unit)}`
              : 'Уведомление создано',
          );
          setRaw('');
          setTouched(false);
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    );
  };

  if (products.isError)
    return <ErrorState error={products.error} onRetry={() => products.refetch()} />;

  return (
    <Card className="p-4">
      <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="rule-product" className="mb-1 block text-xs font-medium text-muted">
            Товар
          </label>
          <select
            id="rule-product"
            value={productId}
            disabled={products.isPending}
            aria-invalid={!!productError}
            onChange={(e) => onProduct(e.target.value)}
            className={clsx(selectCls, productError && 'border-danger')}
          >
            <option value="">{products.isPending ? 'Загрузка…' : 'Выберите товар'}</option>
            {products.data?.items.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({unitLabel(p.unit)})
              </option>
            ))}
          </select>
          {productError && <p className="mt-1 text-xs text-danger">{productError}</p>}
        </div>

        <div>
          <label htmlFor="rule-supplier" className="mb-1 block text-xs font-medium text-muted">
            Поставщик
          </label>
          <select
            id="rule-supplier"
            value={supplierId}
            disabled={!productId || offers.isPending}
            onChange={(e) => setSupplierId(e.target.value)}
            className={selectCls}
          >
            <option value="">Все поставщики</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.usable ? '' : ' (нет актуальной цены)'}
              </option>
            ))}
          </select>
          {offers.isError && (
            <p className="mt-1 text-xs text-danger">Не удалось загрузить поставщиков</p>
          )}
        </div>

        <div>
          <label htmlFor="rule-target" className="mb-1 block text-xs font-medium text-muted">
            Целевая цена (не выше)
          </label>
          <div className="relative">
            <input
              id="rule-target"
              inputMode="decimal"
              placeholder="Например, 12 000"
              value={raw}
              aria-invalid={!!priceError}
              aria-describedby="rule-target-hint"
              onChange={(e) => setRaw(e.target.value)}
              className={clsx(
                'tabular h-10 w-full rounded-lg border bg-surface px-3 pr-16 text-sm outline-none focus:border-primary',
                priceError ? 'border-danger' : 'border-line',
              )}
            />
            <span className="absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">
              сум/{product ? unitLabel(product.unit) : 'ед.'}
            </span>
          </div>
          <p id="rule-target-hint" className="mt-1 text-xs text-muted">
            {!product
              ? 'Сначала выберите товар'
              : offers.isPending
                ? 'Загружаем цены…'
                : bestNow != null
                  ? `Сейчас от ${pricePerUnit(bestNow, product.unit)}`
                  : 'Сейчас нет актуальных предложений'}
          </p>
          {priceError && <p className="mt-0.5 text-xs text-danger">{priceError}</p>}
        </div>

        <div className="sm:col-span-2">
          <Button type="submit" className="w-full sm:w-auto" loading={create.isPending}>
            <BellRing className="size-4" /> Создать уведомление
          </Button>
        </div>
      </form>
    </Card>
  );
}

function RuleRow({ rule, onDelete }: { rule: PriceRuleDto; onDelete: () => void }) {
  const { update } = usePriceRuleMutations();
  return (
    <Card className={clsx('flex gap-3 p-3', !rule.active && 'opacity-70')}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link to={`/products/${rule.productId}`} className="font-medium hover:underline">
            {rule.productName}
          </Link>
          <span className="text-xs text-muted">· {rule.supplierName}</span>
          {rule.active && rule.matchedNow && <Badge tone="success">Цена достигнута</Badge>}
          {!rule.active && <Badge>Выключено</Badge>}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 text-xs">
          <span>
            Цель:{' '}
            <span className="tabular font-semibold">
              {pricePerUnit(rule.targetPrice, rule.unit)}
            </span>
          </span>
          <span className="text-muted">
            Сейчас:{' '}
            <span className="tabular">
              {rule.currentBestPrice
                ? pricePerUnit(rule.currentBestPrice, rule.unit)
                : 'нет актуальных цен'}
            </span>
          </span>
        </div>
        <p className="mt-0.5 text-[11px] text-muted">
          {rule.lastChecked ? `Проверено ${relativeTime(rule.lastChecked)}` : 'Ещё не проверялось'}{' '}
          · срабатываний: {rule.triggerCount}
        </p>
      </div>
      <div className="flex flex-col items-end justify-between gap-2">
        <Toggle
          checked={rule.active}
          disabled={update.isPending}
          label={`${rule.active ? 'Выключить' : 'Включить'} уведомление для «${rule.productName}»`}
          onChange={(active) =>
            update.mutate({ id: rule.id, active }, { onError: (e) => toast.error(errorMessage(e)) })
          }
        />
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Удалить уведомление для «${rule.productName}»`}
          className="rounded-md p-1 text-muted hover:text-danger"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </Card>
  );
}

function TriggerHistory() {
  const q = usePriceTriggers();
  if (q.isPending) return <ListSkeleton rows={2} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.data.length === 0)
    return (
      <EmptyState
        icon={<History className="size-6" />}
        title="Срабатываний пока нет"
        text="Когда цена опустится до целевой, после проверки здесь появится запись."
      />
    );
  return (
    <ul className="space-y-1.5">
      {q.data.map((t) => (
        <li key={t.id}>
          <Card className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <div className="min-w-0">
              <p className="truncate font-medium">{t.productName}</p>
              <p className="truncate text-xs text-muted">
                {t.supplierName} · цель {pricePerUnit(t.targetPrice, t.unit)}
              </p>
            </div>
            <div className="text-right">
              <p className="tabular font-semibold text-success">{pricePerUnit(t.price, t.unit)}</p>
              <p className="text-[11px] text-muted">{relativeTime(t.triggeredAt)}</p>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export function PriceRulesPanel() {
  const rules = usePriceRules();
  const { check, remove } = usePriceRuleMutations();
  const [toDelete, setToDelete] = useState<PriceRuleDto | null>(null);
  const activeCount = rules.data?.filter((r) => r.active).length ?? 0;

  const runCheck = () =>
    check.mutate(undefined, {
      onSuccess: (r) => {
        if (r.checkedRules === 0) toast.info('Нет активных уведомлений для проверки');
        else if (r.newTriggers.length === 0)
          toast.info(
            `Проверено ${r.checkedRules} ${plural(r.checkedRules, ['правило', 'правила', 'правил'])} — новых совпадений нет`,
          );
        else {
          const first = r.newTriggers[0]!;
          toast.success(
            `Найдено ${r.newTriggers.length} ${plural(r.newTriggers.length, ['совпадение', 'совпадения', 'совпадений'])}: ` +
              `«${first.productName}» у ${first.supplierName} — ${pricePerUnit(first.price, first.unit)}`,
          );
        }
      },
      onError: (e) => toast.error(errorMessage(e)),
    });

  return (
    <div>
      <div className="mb-3 flex items-start gap-2 rounded-xl bg-primary-soft p-3 text-xs text-ink">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="flex-1">{NOTE}</p>
        <DemoBadge />
      </div>

      <CreateRuleForm />

      <SectionTitle
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={runCheck}
            loading={check.isPending}
            disabled={activeCount === 0}
          >
            {!check.isPending && <RefreshCw className="size-4" />} Проверить сейчас
          </Button>
        }
      >
        Мои правила{rules.data ? ` · ${rules.data.length}` : ''}
      </SectionTitle>
      {rules.isPending ? (
        <ListSkeleton rows={3} />
      ) : rules.isError ? (
        <ErrorState error={rules.error} onRetry={() => rules.refetch()} />
      ) : rules.data.length === 0 ? (
        <EmptyState
          icon={<BellRing className="size-6" />}
          title="Ценовых уведомлений пока нет"
          text="Выберите товар и целевую цену — мы покажем, когда предложение опустится до неё."
        />
      ) : (
        <ul className="space-y-2">
          {rules.data.map((r) => (
            <li key={r.id}>
              <RuleRow rule={r} onDelete={() => setToDelete(r)} />
            </li>
          ))}
        </ul>
      )}

      <SectionTitle>История срабатываний</SectionTitle>
      <TriggerHistory />
      <p className="mt-3 text-[11px] text-muted">
        Цены — демонстрационные данные и не отражают реальный рынок.
      </p>

      <ConfirmDialog
        open={toDelete !== null}
        title="Удалить уведомление?"
        text={
          toDelete
            ? `«${toDelete.productName}» · ${toDelete.supplierName}. История срабатываний тоже будет удалена.`
            : undefined
        }
        confirmText="Удалить"
        danger
        loading={remove.isPending}
        onClose={() => setToDelete(null)}
        onConfirm={() =>
          toDelete &&
          remove.mutate(toDelete.id, {
            onSuccess: () => {
              toast.success('Уведомление удалено');
              setToDelete(null);
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
    </div>
  );
}
