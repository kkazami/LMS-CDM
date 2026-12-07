import { useEffect } from 'react';
import { create } from 'zustand';
import { isIcsUser } from '../lib/ite-eligibility';
import { storage } from '../lib/storage';
import { useAuthStore } from '../stores/auth-store';

type ShortcutState = {
  hiddenByKey: Record<string, boolean | undefined>;
  load: (key: string) => Promise<void>;
  setHidden: (key: string, hidden: boolean) => void;
  /** Which screen edge the closed tab sits on, and how far down (0 top to 1 bottom). */
  positionByKey: Record<string, NotesTabPosition | undefined>;
  loadPosition: (key: string) => Promise<void>;
  setPosition: (key: string, position: NotesTabPosition) => void;
};

export type NotesTabPosition = { side: 'left' | 'right'; ratio: number };
const defaultPosition: NotesTabPosition = { side: 'right', ratio: 0.47 };
const clampRatio = (value: number) => Math.max(0, Math.min(1, value));

/** Stored as "left:0.30"; a bare number (older builds) means the right edge. */
function parsePosition(value: string | null): NotesTabPosition {
  if (!value) return defaultPosition;
  const [first, second] = value.split(':');
  const side = second === undefined ? 'right' : first === 'left' ? 'left' : 'right';
  const ratio = Number(second ?? first);
  return Number.isFinite(ratio) ? { side, ratio: clampRatio(ratio) } : defaultPosition;
}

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
  positionByKey: {},
  async loadPosition(key) {
    if (get().positionByKey[key] !== undefined) return;
    const position = await storage.getItem(key).then(parsePosition, () => defaultPosition);
    set(state => state.positionByKey[key] === undefined ? { positionByKey: { ...state.positionByKey, [key]: position } } : state);
  },
  setPosition(key, position) {
    set(state => ({ positionByKey: { ...state.positionByKey, [key]: position } }));
    pendingWrite = pendingWrite.then(() => storage.setItem(key, `${position.side}:${position.ratio.toFixed(4)}`)).catch(() => {});
  },
}));

export function useQuickNotesShortcut() {
  // Quick Notes is available to every ICS account (students and instructors), as on the web.
  const userId = useAuthStore(({ user }) => isIcsUser(user) ? user?.id : undefined);
  const isStudent = useAuthStore(({ user }) => user?.role.toUpperCase() === 'STUDENT');
  const key = userId ? `lumina_quick_notes_hidden_${userId}` : undefined;
  const hidden = useShortcutStore(state => key ? state.hiddenByKey[key] : undefined);
  const positionKey = userId ? `lumina_quick_notes_position_${userId}` : undefined;
  const position = useShortcutStore(state => positionKey ? state.positionByKey[positionKey] : undefined) ?? defaultPosition;

  useEffect(() => {
    if (key) void useShortcutStore.getState().load(key);
    if (positionKey) void useShortcutStore.getState().loadPosition(positionKey);
  }, [key, positionKey]);

  return {
    /** True for ICS accounts, known immediately (unlike `hidden`, which loads from storage). */
    available: !!key,
    /** Full notes list for this account's role. */
    notesRoute: (isStudent ? '/student/notes' : '/teacher/notes') as '/student/notes' | '/teacher/notes',
    hidden,
    setHidden(value: boolean) {
      if (key) useShortcutStore.getState().setHidden(key, value);
    },
    /** Edge and height of the tab (shared by every screen), saved per account. */
    position,
    setPosition(next: NotesTabPosition) {
      if (positionKey) useShortcutStore.getState().setPosition(positionKey, { side: next.side, ratio: clampRatio(next.ratio) });
    },
  };
}
