import { useEffect } from 'react';
import { create } from 'zustand';
import { isIcsUser } from '../lib/ite-eligibility';
import { storage } from '../lib/storage';
import { useAuthStore } from '../stores/auth-store';

type ShortcutState = {
  hiddenByKey: Record<string, boolean | undefined>;
  load: (key: string) => Promise<void>;
  setHidden: (key: string, hidden: boolean) => void;
};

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
}));

export function useQuickNotesShortcut() {
  const studentId = useAuthStore(({ user }) => isIcsUser(user) && user?.role.toUpperCase() === 'STUDENT' ? user.id : undefined);
  const key = studentId ? `lumina_quick_notes_hidden_${studentId}` : undefined;
  const hidden = useShortcutStore(state => key ? state.hiddenByKey[key] : undefined);

  useEffect(() => {
    if (key) void useShortcutStore.getState().load(key);
  }, [key]);

  return {
    hidden,
    setHidden(value: boolean) {
      if (key) useShortcutStore.getState().setHidden(key, value);
    },
  };
}
