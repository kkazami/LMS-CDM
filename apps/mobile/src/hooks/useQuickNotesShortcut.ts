import { useEffect } from 'react';
import { create } from 'zustand';
import { isIcsUser } from '../lib/ite-eligibility';
import { storage } from '../lib/storage';
import { useAuthStore } from '../stores/auth-store';

type ShortcutState = {
  hiddenByKey: Record<string, boolean | undefined>;
  load: (key: string) => Promise<void>;
  setHidden: (key: string, hidden: boolean) => void;
  /** Where the closed tab sits along the right edge, 0 (top) to 1 (bottom). */
  ratioByKey: Record<string, number | undefined>;
  loadRatio: (key: string) => Promise<void>;
  setRatio: (key: string, ratio: number) => void;
};

const defaultRatio = 0.47;

let pendingWrite = Promise.resolve();

const useShortcutStore = create<ShortcutState>((set, get) => ({
  hiddenByKey: {},
  async load(key) {
    if (get().hiddenByKey[key] !== undefined) return;
    const hidden = await storage.getItem(key).then(value => value === 'true', () => false);
    set(state => state.hiddenByKey[key] === undefined
      ? { hiddenByKey: { ...state.hiddenByKey, [key]: hidden } }
      : state);
  },
  setHidden(key, hidden) {
    set(state => ({ hiddenByKey: { ...state.hiddenByKey, [key]: hidden } }));
    pendingWrite = pendingWrite.then(() => storage.setItem(key, String(hidden))).catch(() => {});
  },
  ratioByKey: {},
  async loadRatio(key) {
    if (get().ratioByKey[key] !== undefined) return;
    const saved = await storage.getItem(key).then(value => value == null ? NaN : Number(value), () => NaN);
    const ratio = Number.isFinite(saved) ? Math.max(0, Math.min(1, saved)) : defaultRatio;
    set(state => state.ratioByKey[key] === undefined ? { ratioByKey: { ...state.ratioByKey, [key]: ratio } } : state);
  },
  setRatio(key, ratio) {
    set(state => ({ ratioByKey: { ...state.ratioByKey, [key]: ratio } }));
    pendingWrite = pendingWrite.then(() => storage.setItem(key, String(ratio))).catch(() => {});
  },
}));

export function useQuickNotesShortcut() {
  // Quick Notes is available to every ICS account (students and instructors), as on the web.
  const userId = useAuthStore(({ user }) => isIcsUser(user) ? user?.id : undefined);
  const isStudent = useAuthStore(({ user }) => user?.role.toUpperCase() === 'STUDENT');
  const key = userId ? `lumina_quick_notes_hidden_${userId}` : undefined;
  const hidden = useShortcutStore(state => key ? state.hiddenByKey[key] : undefined);
  const ratioKey = userId ? `lumina_quick_notes_position_${userId}` : undefined;
  const ratio = useShortcutStore(state => ratioKey ? state.ratioByKey[ratioKey] : undefined) ?? defaultRatio;

  useEffect(() => {
    if (key) void useShortcutStore.getState().load(key);
    if (ratioKey) void useShortcutStore.getState().loadRatio(ratioKey);
  }, [key, ratioKey]);

  return {
    /** True for ICS accounts, known immediately (unlike `hidden`, which loads from storage). */
    available: !!key,
    /** Full notes list for this account's role. */
    notesRoute: (isStudent ? '/student/notes' : '/teacher/notes') as '/student/notes' | '/teacher/notes',
    hidden,
    setHidden(value: boolean) {
      if (key) useShortcutStore.getState().setHidden(key, value);
    },
    /** Vertical position of the tab (shared by every screen), saved per account. */
    ratio,
    setRatio(value: number) {
      if (ratioKey) useShortcutStore.getState().setRatio(ratioKey, Math.max(0, Math.min(1, value)));
    },
  };
}
