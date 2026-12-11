import { create } from 'zustand';
import { reduceIteNavExpanded, type IteNavAction } from '../lib/ite-nav-layout';

interface IteNavStore {
  expanded: boolean;
  dispatch: (action: IteNavAction) => boolean;
}

/**
 * ITE-only store for the collapsible bottom navigation pill state.
 * Persists across tab switches and course route transitions; never read by ICS or IBE.
 */
export const useIteNavStore = create<IteNavStore>((set, get) => ({
  expanded: false,
  dispatch(action) {
    const next = reduceIteNavExpanded(get().expanded, action);
    if (next.expanded !== get().expanded) {
      set({ expanded: next.expanded });
    }
    return next.consumed;
  },
}));
