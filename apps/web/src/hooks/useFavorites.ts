import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../services/api';
import { toast } from '../stores/toast';
import { haptic } from '../lib/telegram';

export function useFavoriteIds() {
  const q = useQuery({ queryKey: ['favorites', 'ids'], queryFn: api.favorites.ids, staleTime: 5 * 60_000 });
  return new Set(q.data ?? []);
}

export function useToggleFavorite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, on }: { productId: string; on: boolean; name?: string }) =>
      on ? api.favorites.add(productId) : api.favorites.remove(productId),
    onMutate: async ({ productId, on }) => {
      // Optimistic heart toggle
      await qc.cancelQueries({ queryKey: ['favorites', 'ids'] });
      const prev = qc.getQueryData<string[]>(['favorites', 'ids']) ?? [];
      qc.setQueryData(['favorites', 'ids'], on ? [productId, ...prev] : prev.filter((id) => id !== productId));
      return { prev };
    },
    onSuccess: (ids, { on, name }) => {
      qc.setQueryData(['favorites', 'ids'], ids);
      qc.invalidateQueries({ queryKey: ['favorites', 'list'] });
      haptic.select();
      toast.info(on ? `${name ?? 'Товар'} в избранном` : `${name ?? 'Товар'} убран из избранного`);
    },
    onError: (e, _v, ctx) => {
      if (ctx) qc.setQueryData(['favorites', 'ids'], ctx.prev);
      toast.error(errorMessage(e));
    },
  });
}
