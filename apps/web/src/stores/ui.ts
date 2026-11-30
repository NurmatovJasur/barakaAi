import { create } from 'zustand';

/** Global panels that stay available on every screen. */
interface UiState {
  cartOpen: boolean;
  assistantOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  openAssistant: () => void;
  closeAssistant: () => void;
}

export const useUi = create<UiState>((set) => ({
  cartOpen: false,
  assistantOpen: false,
  openCart: () => set({ cartOpen: true, assistantOpen: false }),
  closeCart: () => set({ cartOpen: false }),
  openAssistant: () => set({ assistantOpen: true, cartOpen: false }),
  closeAssistant: () => set({ assistantOpen: false }),
}));
