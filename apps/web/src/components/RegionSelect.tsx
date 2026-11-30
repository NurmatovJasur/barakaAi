import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { TASHKENT_DISTRICTS } from '@smp/shared';
import { api, errorMessage } from '../services/api';
import { useAuth } from '../stores/auth';
import { toast } from '../stores/toast';

/** Delivery district: drives zone checks in comparison and the optimizer. */
export function RegionSelect({ compact }: { compact?: boolean }) {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const qc = useQueryClient();
  const update = useMutation({
    mutationFn: api.auth.updateDistrict,
    onSuccess: (u) => {
      setUser(u);
      qc.invalidateQueries({ queryKey: ['alerts'] });
      toast.success(`Доставка: ${u.business?.district}, Ташкент`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const district = user?.business?.district ?? '';

  return (
    <label className="relative flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm text-ink hover:bg-surface-2">
      <MapPin className="size-4 text-primary" aria-hidden />
      <span className={compact ? 'max-w-20 truncate' : ''}>{district || 'Район'}</span>
      <select
        aria-label="Район доставки"
        value={district}
        disabled={update.isPending}
        onChange={(e) => update.mutate(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="" disabled>
          Выберите район
        </option>
        {TASHKENT_DISTRICTS.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>
    </label>
  );
}
