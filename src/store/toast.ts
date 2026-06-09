// crewmap — toast store (v0.5).
//
// Tiny transient-message surface for undo/redo feedback, dispatch errors,
// watcher errors, etc. Toasts auto-dismiss after a TTL; the user can dismiss
// manually too.
//
// This is the canonical place to surface "something happened" UX feedback.
// Prior to v0.5, errors went to console.warn — which the user only saw in
// devtools. The toast surface is a small step closer to ship-ready polish.

import { create } from 'zustand';

export type ToastSeverity = 'info' | 'success' | 'error';

export interface Toast {
  id: number;
  message: string;
  severity: ToastSeverity;
  /** When the toast appeared (epoch ms). */
  at: number;
  /** Auto-dismiss TTL in ms. 0 = no auto-dismiss. */
  ttl: number;
}

interface ToastState {
  toasts: Toast[];
  push: (message: string, severity: ToastSeverity, ttl?: number) => number;
  info: (message: string, ttl?: number) => number;
  success: (message: string, ttl?: number) => number;
  error: (message: string, ttl?: number) => number;
  dismiss: (id: number) => void;
  clear: () => void;
}

const DEFAULT_TTL_INFO = 2500;
const DEFAULT_TTL_SUCCESS = 2500;
const DEFAULT_TTL_ERROR = 5000;

let counter = 0;

export const useToastStore = create<ToastState>((set) => {
  function pushImpl(message: string, severity: ToastSeverity, ttl?: number): number {
    const id = ++counter;
    const defaultTtl =
      severity === 'error'
        ? DEFAULT_TTL_ERROR
        : severity === 'success'
        ? DEFAULT_TTL_SUCCESS
        : DEFAULT_TTL_INFO;
    const resolved = ttl ?? defaultTtl;
    set((s: ToastState) => ({
      toasts: [
        ...s.toasts,
        { id, message, severity, at: Date.now(), ttl: resolved },
      ],
    }));
    if (resolved > 0) {
      setTimeout(() => {
        set((s: ToastState) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, resolved);
    }
    return id;
  }

  return {
    toasts: [],
    push: pushImpl,
    info(m: string, ttl?: number): number {
      return pushImpl(m, 'info', ttl);
    },
    success(m: string, ttl?: number): number {
      return pushImpl(m, 'success', ttl);
    },
    error(m: string, ttl?: number): number {
      return pushImpl(m, 'error', ttl);
    },
    dismiss(id: number) {
      set((s: ToastState) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    },
    clear() {
      set({ toasts: [] });
    },
  };
});
