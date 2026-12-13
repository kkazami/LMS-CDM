import { create } from 'zustand';
import { storage } from '../lib/storage';
import {
  DEFAULT_ITE_OWL_SPOT,
  iteOwlHiddenStorageKey,
  iteOwlOwnerKey,
  iteOwlSpotStorageKey,
  parseOwlSpot,
  reconcileOwlChatOwner,
  serializeOwlSpot,
  type IteOwlSpot,
  type IteOwlUserLike,
} from '../lib/ite-owl-geometry';

export interface IteOwlChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
  isError?: boolean;
}

export type IteOwlActivityStatus = 'idle' | 'thinking' | 'happy';

interface IteOwlStore {
  /** Active `institute:userId` owner for in-memory chat isolation. */
  ownerKey: string | null;
  chatOpen: boolean;
  hidden: boolean;
  spot: IteOwlSpot | null;
  status: IteOwlActivityStatus;
  /** Strictly in-memory chat transcript; never persisted or logged. */
  messages: IteOwlChatMessage[];
  syncUser: (user: IteOwlUserLike | null | undefined) => Promise<void>;
  openChat: () => void;
  closeChat: () => void;
  setStatus: (status: IteOwlActivityStatus) => void;
  appendMessage: (message: IteOwlChatMessage) => void;
  clearMessages: () => void;
  setHidden: (user: IteOwlUserLike | null | undefined, hidden: boolean) => void;
  saveSpot: (user: IteOwlUserLike | null | undefined, spot: IteOwlSpot) => void;
  reset: () => void;
}

let pendingWrite = Promise.resolve();

export const useIteOwlStore = create<IteOwlStore>((set, get) => ({
  ownerKey: null,
  chatOpen: false,
  hidden: false,
  spot: null,
  status: 'idle',
  messages: [],

  async syncUser(user) {
    const nextOwnerKey = iteOwlOwnerKey(user);
    const current = get();
    const reconciled = reconcileOwlChatOwner(current.ownerKey, nextOwnerKey, current.messages);

    if (!nextOwnerKey) {
      set({
        ownerKey: null,
        chatOpen: false,
        hidden: false,
        spot: null,
        status: 'idle',
        messages: [],
      });
      return;
    }

    if (reconciled.cleared) {
      set({
        ownerKey: nextOwnerKey,
        chatOpen: false,
        status: 'idle',
        messages: [],
        spot: null,
        hidden: false,
      });
    }

    const instituteCode = (user?.institute?.code ?? 'ite').trim().toLowerCase();
    const userId = (user?.id ?? '').trim();
    const [rawSpot, rawHidden] = await Promise.all([
      storage.getItem(iteOwlSpotStorageKey(instituteCode, userId)).catch(() => null),
      storage.getItem(iteOwlHiddenStorageKey(instituteCode, userId)).catch(() => null),
    ]);

    // Guard against stale async completion after account switch or logout.
    if (get().ownerKey !== nextOwnerKey) return;

    set({
      spot: parseOwlSpot(rawSpot),
      hidden: rawHidden === '1',
    });
  },

  openChat() {
    set({ chatOpen: true });
  },

  closeChat() {
    set({ chatOpen: false, status: 'idle' });
  },

  setStatus(status) {
    set({ status });
  },

  appendMessage(message) {
    set((state) => ({ messages: [...state.messages, message] }));
  },

  clearMessages() {
    set({ messages: [], status: 'idle' });
  },

  setHidden(user, hidden) {
    const key = iteOwlOwnerKey(user);
    set({ hidden });
    if (!key) return;
    const instituteCode = (user?.institute?.code ?? 'ite').trim().toLowerCase();
    const userId = (user?.id ?? '').trim();
    pendingWrite = pendingWrite
      .then(() => storage.setItem(iteOwlHiddenStorageKey(instituteCode, userId), hidden ? '1' : '0'))
      .catch(() => {});
  },

  saveSpot(user, spot) {
    const key = iteOwlOwnerKey(user);
    set({ spot });
    if (!key) return;
    const instituteCode = (user?.institute?.code ?? 'ite').trim().toLowerCase();
    const userId = (user?.id ?? '').trim();
    pendingWrite = pendingWrite
      .then(() => storage.setItem(iteOwlSpotStorageKey(instituteCode, userId), serializeOwlSpot(spot)))
      .catch(() => {});
  },

  reset() {
    set({
      ownerKey: null,
      chatOpen: false,
      hidden: false,
      spot: DEFAULT_ITE_OWL_SPOT,
      status: 'idle',
      messages: [],
    });
  },
}));
