import { create } from 'zustand';
import { isCompanionId, type CompanionId } from '@lms/companions';
import type { CompanionState } from '@lms/types';
import { storage } from '../lib/storage';
import { useAuthStore } from './auth-store';

export type CompanionSpot = { side: 'left' | 'right'; ratio: number };
export const DEFAULT_SPOT: CompanionSpot = { side: 'right', ratio: 0.72 };

type Busy = 'idle' | 'thinking' | 'talking';

interface CompanionStore {
  state: CompanionState | null;
  loadedFor: string | null;
  lastFetch: number;
  assistantOpen: boolean;
  pickerOpen: boolean;
  pendingPrompt: string | null;
  busy: Busy;
  spot: CompanionSpot | null;
  refresh: (force?: boolean) => Promise<void>;
  select: (id: CompanionId) => Promise<void>;
  setHidden: (hidden: boolean) => Promise<void>;
  markSeen: () => Promise<void>;
  openAssistant: (prompt?: string) => void;
  closeAssistant: () => void;
  takePendingPrompt: () => string | null;
  setPickerOpen: (open: boolean) => void;
  setBusy: (busy: Busy) => void;
  loadSpot: (userId: string) => Promise<void>;
  saveSpot: (userId: string, spot: CompanionSpot) => void;
  reset: () => void;
}

const api = () => useAuthStore.getState().api;
const spotKey = (userId: string) => `lumina_companion_spot_${userId}`;
let pendingWrite = Promise.resolve();

/** ICS companion: server state (level, unlocks, choice) plus local UI state. */
export const useCompanionStore = create<CompanionStore>((set, get) => ({
  state: null,
  loadedFor: null,
  lastFetch: 0,
  assistantOpen: false,
  pickerOpen: false,
  pendingPrompt: null,
  busy: 'idle',
  spot: null,

  async refresh(force = false) {
    const userId = useAuthStore.getState().user?.id ?? null;
    if (!userId) return;
    if (!force && get().loadedFor === userId && Date.now() - get().lastFetch < 30_000) return;
    set({ lastFetch: Date.now() });
    try {
      const state = await api().companion.get();
      if (useAuthStore.getState().user?.id === userId) set({ state, loadedFor: userId });
    } catch { /* keep the last state */ }
  },
  async select(id) {
    set(s => ({ state: s.state ? { ...s.state, selectedId: id } : s.state }));
    try { set({ state: await api().companion.update({ companionId: id }) }); }
    catch { void get().refresh(true); }
  },
  async setHidden(hidden) {
    set(s => ({ state: s.state ? { ...s.state, hidden } : s.state }));
    try { await api().companion.update({ hidden }); } catch { /* local state still applies */ }
  },
  async markSeen() {
    set(s => ({ state: s.state ? { ...s.state, newlyUnlocked: [] } : s.state }));
    try { await api().companion.markSeen(); } catch { /* retried next load */ }
  },
  openAssistant(prompt) { set({ assistantOpen: true, pickerOpen: false, pendingPrompt: prompt ?? null }); },
  closeAssistant() { set({ assistantOpen: false, busy: 'idle' }); },
  takePendingPrompt() {
    const prompt = get().pendingPrompt;
    if (prompt) set({ pendingPrompt: null });
    return prompt;
  },
  setPickerOpen(open) { set({ pickerOpen: open }); },
  setBusy(busy) { set({ busy }); },
  async loadSpot(userId) {
    const raw = await storage.getItem(spotKey(userId)).catch(() => null);
    const [side, ratio] = (raw ?? '').split(':');
    const value = Number(ratio);
    set({ spot: (side === 'left' || side === 'right') && Number.isFinite(value) ? { side, ratio: Math.max(0, Math.min(1, value)) } : DEFAULT_SPOT });
  },
  saveSpot(userId, spot) {
    set({ spot });
    pendingWrite = pendingWrite.then(() => storage.setItem(spotKey(userId), `${spot.side}:${spot.ratio.toFixed(4)}`)).catch(() => {});
  },
  reset() { set({ state: null, loadedFor: null, lastFetch: 0, assistantOpen: false, pickerOpen: false, pendingPrompt: null, busy: 'idle', spot: null }); },
}));

export function selectedCompanion(state: CompanionState | null): CompanionId {
  return state && isCompanionId(state.selectedId) ? state.selectedId : 'pompom';
}
