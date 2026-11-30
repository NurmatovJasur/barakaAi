import { useQuery } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useFavoriteIds } from '../../hooks/useFavorites';
import { Button, EmptyState, ErrorState } from '../../components/ui';
import { ProductCard, ProductGridSkeleton } from '../../components/ProductCard';

export function FavoritesPage() {
  const ids = useFavoriteIds();
  const q = useQuery({ queryKey: ['favorites', 'list'], queryFn: api.favorites.list });
  // Hide items un-hearted on this page right away
  const items = (q.data ?? []).filter((p) => ids.has(p.id));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Избранное</h1>
      <p className="mb-4 text-sm text-muted">Товары, которые вы закупаете регулярно, — добавляйте их в корзину в один клик.</p>
      {q.isPending ? (
        <ProductGridSkeleton count={4} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Heart className="size-6" />}
          title="Пока пусто"
          text="Нажмите ♡ на карточке товара, чтобы сохранить его здесь."
          action={
            <Link to="/catalog">
              <Button>Перейти в каталог</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
      )}
    </div>
  );
}
