import { create } from 'zustand';

/** Lets a header button open the assistant when the floating chat bubble is hidden (ICS). */
export const useChatbotStore = create<{ isOpen: boolean; setOpen: (open: boolean) => void }>(set => ({
  isOpen: false,
  setOpen: open => set({ isOpen: open }),
}));
