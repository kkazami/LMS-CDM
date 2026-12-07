import React, { useEffect, useId } from 'react';
import { AppState } from 'react-native';
import { usePathname } from 'expo-router';
import { create } from 'zustand';
import { isIcsUser } from '../../lib/ite-eligibility';
import { useAuthStore } from '../../stores/auth-store';
import { useChatbotStore } from '../../stores/chatbot-store';
import { useCompanionStore } from '../../stores/companion-store';
import { AssistantSheet } from './AssistantSheet';
import { CompanionDock } from './CompanionDock';
import { CompanionPicker } from './CompanionPicker';
import { UnlockModal } from './UnlockModal';

const COMPANION_ROLES = new Set(['STUDENT', 'PROFESSOR', 'TEACHER', 'INSTRUCTOR']);

/** ICS students and instructors get the companion; everyone else keeps the classic assistant. */
export function isCompanionUser(user?: { role?: string; institute?: { code?: string } } | null) {
  return isIcsUser(user) && COMPANION_ROLES.has((user?.role ?? '').toUpperCase());
}

// Tab layouts stay mounted under pushed screens: only the newest layer draws.
const useLayers = create<{ stack: string[] }>(() => ({ stack: [] }));

export function CompanionLayer() {
  const key = useId();
  const top = useLayers(s => s.stack[s.stack.length - 1] === key);
  const userId = useAuthStore(s => s.user?.id);
  const hasState = useCompanionStore(s => s.state !== null);
  const pathname = usePathname();
  const headerOpen = useChatbotStore(s => s.isOpen);

  useEffect(() => {
    useLayers.setState(s => ({ stack: [...s.stack, key] }));
    return () => useLayers.setState(s => ({ stack: s.stack.filter(k => k !== key) }));
  }, [key]);

  useEffect(() => {
    if (!userId) return;
    const store = useCompanionStore.getState();
    if (store.loadedFor && store.loadedFor !== userId) store.reset();
    void store.loadSpot(userId);
    void store.refresh(true);
  }, [userId]);

  // Re-check unlocks and nudges as the student moves around and returns to the app.
  useEffect(() => { if (top) void useCompanionStore.getState().refresh(); }, [pathname, top]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s === 'active') void useCompanionStore.getState().refresh(); });
    return () => sub.remove();
  }, []);

  // The ICS header's chat button opens the companion assistant.
  useEffect(() => {
    if (!top || !headerOpen) return;
    useChatbotStore.getState().setOpen(false);
    useCompanionStore.getState().openAssistant();
  }, [headerOpen, top]);

  if (!top || !hasState) return null;
  return (
    <>
      <CompanionDock />
      <AssistantSheet />
      <CompanionPicker />
      <UnlockModal />
    </>
  );
}
