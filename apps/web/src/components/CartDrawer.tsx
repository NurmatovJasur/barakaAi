import { Columns3, ShoppingCart, Sparkles, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useBasket, useBasketMutations } from '../hooks/useBasket';
import { useOptimize } from '../hooks/useOptimize';
import { useAuth } from '../stores/auth';
import { useUi } from '../stores/ui';
import { Drawer } from './Drawer';
import { QuantityInput } from './QuantityInput';
import { Button, EmptyState } from './ui';
import { plural, pricePerUnit, uzs } from '../utils/format';

/** Basket available from any screen. */
export function CartDrawer() {
  const { cartOpen, closeCart } = useUi();
  const basket = useBasket();
  const { update, remove } = useBasketMutations();
  const optimize = useOptimize();
  const district = useAuth((s) => s.user?.business?.district ?? undefined);
  const items = basket.data?.items ?? [];

  return (
    <Drawer
      open={cartOpen}
      onClose={closeCart}
      title={
        <span className="flex items-center gap-2">
          <ShoppingCart className="size-5 text-primary" /> Корзина
          {items.length > 0 && (
            <span className="text-sm font-normal text-muted">
              {items.length} {plural(items.length, ['товар', 'товара', 'товаров'])}
            </span>
          )}
        </span>
      }
      footer={
        items.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-muted">Примерно, без доставки</span>
              <span className="tabular text-lg font-bold">{uzs(basket.data?.estimatedTotal)}</span>
            </div>
            <Button
              size="lg"
              className="w-full"
              loading={optimize.isPending}
              onClick={() => optimize.mutate({ items, district }, { onSuccess: closeCart })}
            >
              <Sparkles className="size-5" /> Оптимизировать закупку
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Link to="/compare" onClick={closeCart} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-line text-sm font-medium">
                <Columns3 className="size-4" /> Сравнить цены
              </Link>
              <Link to="/basket" onClick={closeCart} className="inline-flex h-10 items-center justify-center rounded-lg border border-line text-sm font-medium">
                Открыть корзину
              </Link>
            </div>
          </div>
        )
      }
    >
      {items.length === 0 ? (
        <EmptyState
          title="Корзина пуста"
          text="Добавьте товары кнопкой «В корзину» — здесь появится закупка и её примерная стоимость."
          action={
            <Link to="/catalog" onClick={closeCart}>
              <Button>Перейти в каталог</Button>
            </Link>
          }
        />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((i) => (
            <li key={i.id} className="py-3">
              <div className="flex items-start justify-between gap-2">
                <Link to={`/products/${i.productId}`} onClick={closeCart} className="min-w-0">
                  <p className="truncate font-medium">{i.productName}</p>
                  <p className="text-xs text-muted">{i.minPrice ? `от ${pricePerUnit(i.minPrice, i.unit)}` : 'нет предложений'}</p>
                </Link>
                <button aria-label={`Удалить ${i.productName}`} onClick={() => remove.mutate(i.id)} className="rounded-md p-1 text-muted hover:text-danger">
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
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  );
}
