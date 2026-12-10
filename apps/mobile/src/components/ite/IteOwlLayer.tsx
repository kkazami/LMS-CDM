import React, { useEffect, useId } from 'react';
import { create } from 'zustand';
import { useAuthStore } from '../../stores/auth-store';
import { useChatbotStore } from '../../stores/chatbot-store';
import { useIteOwlStore } from '../../stores/ite-owl-store';
import { isIteOwlUser } from '../../lib/ite-owl-geometry';
import { IteOwlDock } from './IteOwlDock';
import { IteOwlChatSheet } from './IteOwlChatSheet';

// Only the top-most mounted ITE owl layer renders when layouts stay mounted underneath.
const useOwlLayers = create<{ stack: string[] }>(() => ({ stack: [] }));

export function IteOwlLayer() {
  const layerKey = useId();
  const isTop = useOwlLayers((s) => s.stack[s.stack.length - 1] === layerKey);
  const user = useAuthStore((s) => s.user);
  const externalChatOpen = useChatbotStore((s) => s.isOpen);

  useEffect(() => {
    useOwlLayers.setState((s) => ({ stack: [...s.stack, layerKey] }));
    return () =>
      useOwlLayers.setState((s) => ({
        stack: s.stack.filter((k) => k !== layerKey),
      }));
  }, [layerKey]);

  // Keep per-user position/hidden preferences synced and wipe chat history on logout or account switch.
  useEffect(() => {
    void useIteOwlStore.getState().syncUser(user);
  }, [user?.id, user?.role, user?.institute?.code]);

  // Support external open requests (e.g. header/menu button).
  useEffect(() => {
    if (!isTop || !externalChatOpen) return;
    useChatbotStore.getState().setOpen(false);
    useIteOwlStore.getState().openChat();
  }, [externalChatOpen, isTop]);

  if (!isTop || !isIteOwlUser(user)) {
    return null;
  }

  return (
    <>
      <IteOwlDock />
      <IteOwlChatSheet />
    </>
  );
}
