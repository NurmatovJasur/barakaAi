import { useQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { api } from '../services/api';

/** Which alerts this device has seen. Per-viewer convenience only; alerts themselves come from the API. */
interface SeenState {
  seen: string[];
  markSeen: (ids: string[]) => void;
}

export const useSeenAlerts = create<SeenState>()(
  persist(
    (set, get) => ({
      seen: [],
      markSeen: (ids) => set({ seen: [...new Set([...get().seen, ...ids])].slice(-500) }),
    }),
    {
      name: 'smp.alerts.seen',
      storage: createJSONStorage(() => {
        try {
          return localStorage;
        } catch {
          return sessionStorage;
        }
      }),
    },
  ),
);

export function useAlerts(min = 5) {
  return useQuery({ queryKey: ['alerts', min], queryFn: () => api.alerts.list(min), staleTime: 5 * 60_000 });
}

/** Unread alerts about products the user buys (default threshold). */
export function useUnreadAlerts() {
  const q = useAlerts();
  const seen = useSeenAlerts((s) => s.seen);
  return (q.data?.items ?? []).filter((a) => a.relevant && !seen.includes(a.id)).length;
}
