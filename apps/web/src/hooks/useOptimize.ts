import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { BasketItemDto } from '@smp/shared';
import { api, errorMessage } from '../services/api';
import { haptic } from '../lib/telegram';
import { toast } from '../stores/toast';

/** Runs the server-side optimizer for the basket and opens the result. */
export function useOptimize() {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: ({ items, district }: { items: BasketItemDto[]; district?: string }) =>
      api.optimizer.calculate({
        items: items.map((i) => ({ productId: i.productId, quantity: Number(i.quantity), unit: i.unit })),
        deliveryDistrict: district || undefined,
      }),
    onSuccess: (run) => {
      if (run.optimizationStatus === 'INFEASIBLE') haptic.warning();
      else haptic.success();
      navigate(`/optimizer/${run.id}`);
    },
    onError: (e) => {
      haptic.error();
      toast.error(errorMessage(e));
    },
  });
}
