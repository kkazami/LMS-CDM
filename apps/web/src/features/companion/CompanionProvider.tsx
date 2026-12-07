"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { companionInfo, isCompanionId, type CompanionId } from "@lms/companions";
import type { CompanionState } from "@lms/types";
import { BADGES_EARNED_EVENT } from "@/lib/gamification/badge-links";

import { COMPANION_REFRESH_EVENT } from "./events";

export { COMPANION_REFRESH_EVENT };

interface CompanionContextValue {
  institute: string;
  userId: string;
  userName: string;
  state: CompanionState | null;
  companionId: CompanionId;
  refresh: () => Promise<void>;
  select: (id: CompanionId) => Promise<void>;
  setHidden: (hidden: boolean) => Promise<void>;
  markSeen: () => Promise<void>;
  assistantOpen: boolean;
  openAssistant: (prompt?: string) => void;
  closeAssistant: () => void;
  /** A prompt queued by openAssistant(prompt). */
  pendingPrompt: string | null;
  takePendingPrompt: () => string | null;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  /** Companion animation mode driven by the assistant. */
  busy: "idle" | "thinking" | "talking";
  setBusy: (busy: "idle" | "thinking" | "talking") => void;
}

const CompanionContext = createContext<CompanionContextValue | null>(null);

export function useCompanion() {
  return useContext(CompanionContext);
}

async function json<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message ?? "Request failed");
  return body as T;
}

export function CompanionProvider({ institute, userId, userName, children }: { institute: string; userId: string; userName: string; children: ReactNode }) {
  const [state, setState] = useState<CompanionState | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState<"idle" | "thinking" | "talking">("idle");
  const pending = useRef<string | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const lastFetch = useRef(0);
  const pathname = usePathname();

  const refresh = useCallback(async () => {
    lastFetch.current = Date.now();
    try { setState(await json<CompanionState>("/api/companion")); } catch { /* keep the last state */ }
  }, []);

  // Load, then re-check on navigation (throttled), focus and XP events.
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (Date.now() - lastFetch.current > 45_000) void refresh();
  }, [pathname, refresh]);
  useEffect(() => {
    const onEvent = () => void refresh();
    const onFocus = () => { if (Date.now() - lastFetch.current > 60_000) void refresh(); };
    window.addEventListener(COMPANION_REFRESH_EVENT, onEvent);
    window.addEventListener(BADGES_EARNED_EVENT, onEvent);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener(COMPANION_REFRESH_EVENT, onEvent);
      window.removeEventListener(BADGES_EARNED_EVENT, onEvent);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  const select = useCallback(async (id: CompanionId) => {
    setState((s) => (s ? { ...s, selectedId: id } : s));
    try { setState(await json<CompanionState>("/api/companion", { method: "PATCH", body: JSON.stringify({ companionId: id }) })); }
    catch { void refresh(); }
  }, [refresh]);

  const setHidden = useCallback(async (hidden: boolean) => {
    setState((s) => (s ? { ...s, hidden } : s));
    try { await json("/api/companion", { method: "PATCH", body: JSON.stringify({ hidden }) }); } catch { /* local state still applies */ }
  }, []);

  const markSeen = useCallback(async () => {
    setState((s) => (s ? { ...s, newlyUnlocked: [] } : s));
    try { await json("/api/companion/seen", { method: "POST", body: "{}" }); } catch { /* retried next load */ }
  }, []);

  const openAssistant = useCallback((prompt?: string) => {
    pending.current = prompt ?? null;
    setPendingPrompt(prompt ?? null);
    setPickerOpen(false);
    setAssistantOpen(true);
  }, []);
  const takePendingPrompt = useCallback(() => {
    const p = pending.current;
    pending.current = null;
    setPendingPrompt(null);
    return p;
  }, []);

  const companionId: CompanionId = state && isCompanionId(state.selectedId) ? state.selectedId : "pompom";

  const value = useMemo<CompanionContextValue>(() => ({
    institute, userId, userName, state, companionId, refresh, select, setHidden, markSeen,
    assistantOpen, openAssistant, closeAssistant: () => setAssistantOpen(false), pendingPrompt, takePendingPrompt,
    pickerOpen, setPickerOpen, busy, setBusy,
  }), [institute, userId, userName, state, companionId, refresh, select, setHidden, markSeen, assistantOpen, openAssistant, pendingPrompt, takePendingPrompt, pickerOpen, busy]);

  return <CompanionContext.Provider value={value}>{children}</CompanionContext.Provider>;
}

export function companionName(id: CompanionId) {
  return companionInfo(id).name;
}
