// crewmap — selection store.

import { create } from 'zustand';

interface SelectionState {
  selectedId: string | null;
  hoverId: string | null;
  setSelection: (id: string | null) => void;
  setHover: (id: string | null) => void;
  clear: () => void;
}

export const useSelectionStore = create<SelectionState>((set) => ({
  selectedId: null,
  hoverId: null,
  setSelection(id: string | null) {
    set({ selectedId: id });
  },
  setHover(id: string | null) {
    set({ hoverId: id });
  },
  clear() {
    set({ selectedId: null, hoverId: null });
  },
}));
