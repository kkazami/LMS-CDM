"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Lock, X } from "lucide-react";
import { COMPANIONS, isCompanionId, type CompanionId } from "@lms/companions";
import type { CompanionState } from "@lms/types";
import CompanionSprite, { type SpriteReaction } from "./CompanionSprite";
import { useCompanion } from "./CompanionProvider";

/** Grid of all nine companions: unlocked ones can be chosen, locked ones show their level. */
export function CompanionGrid({ state, selectedId, onSelect, size = 72 }: {
  state: CompanionState;
  selectedId: string;
  onSelect: (id: CompanionId) => void;
  size?: number;
}) {
  const [preview, setPreview] = useState<SpriteReaction | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  return (
    <ul className="grid grid-cols-3 gap-2 sm:gap-3" role="listbox" aria-label="Companions">
      {COMPANIONS.map((c) => {
        const unlocked = state.unlockedIds.includes(c.id);
        const selected = selectedId === c.id;
        return (
          <li key={c.id} role="option" aria-selected={selected} aria-disabled={!unlocked}>
            <button
              type="button"
              disabled={!unlocked}
              onClick={() => { onSelect(c.id); setPreviewId(c.id); setPreview({ id: "hop", nonce: Date.now() }); }}
              onMouseEnter={() => { if (unlocked && !selected) { setPreviewId(c.id); setPreview({ id: "giggle", nonce: Date.now() }); } }}
              className={`relative flex w-full flex-col items-center rounded-2xl px-1 pb-2.5 pt-2 text-center transition ${
                selected
                  ? "bg-white dark:bg-[#22263A] ring-2 ring-[var(--institute-accent,#FF7517)]"
                  : unlocked
                    ? "bg-white dark:bg-[#1E2233] ring-1 ring-black/[0.05] dark:ring-white/5 hover:ring-[var(--institute-accent,#FF7517)]/40 active:scale-[0.98]"
                    : "bg-slate-100/70 dark:bg-white/[0.03] cursor-not-allowed"
              }`}
              aria-label={unlocked ? `${c.name}${selected ? ", selected" : ""}. ${c.tagline}` : `${c.name}, unlocks at level ${c.unlockLevel}`}
            >
              {selected ? (
                <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-[var(--institute-accent,#FF7517)] text-white" aria-hidden>
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
              ) : null}
              <CompanionSprite
                id={c.id}
                size={size}
                silhouette={!unlocked}
                still={!unlocked}
                mode="idle"
                reaction={previewId === c.id ? preview : null}
              />
              <span className={`mt-1 text-[13px] font-semibold ${unlocked ? "text-slate-900 dark:text-[#F0F2F8]" : "text-slate-400 dark:text-[#6F7689]"}`}>
                {unlocked ? c.name : "???"}
              </span>
              <span className={`mt-0.5 inline-flex items-center gap-1 text-[11px] ${unlocked ? "text-slate-500 dark:text-[#8E95A8]" : "text-slate-400 dark:text-[#6F7689]"}`}>
                {unlocked ? `Lv ${c.unlockLevel}` : <><Lock className="h-3 w-3" aria-hidden />Lv {c.unlockLevel}</>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Level progress line used in the picker header and achievements. */
export function CompanionProgress({ state }: { state: CompanionState }) {
  if (state.role === "INSTRUCTOR") {
    return <p className="text-sm text-slate-500 dark:text-[#8E95A8]">All companions are unlocked for instructors.</p>;
  }
  const remaining = state.nextUnlock ? COMPANIONS.find((c) => c.id === state.nextUnlock!.id) : null;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold text-slate-900 dark:text-[#F0F2F8]">Level {state.level}</span>
        <span className="text-slate-500 dark:text-[#8E95A8]">{state.unlockedIds.length} of {COMPANIONS.length} unlocked</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.progressPercent)} aria-label="Progress to the next level">
        <motion.div className="h-full rounded-full bg-[var(--institute-accent,#FF7517)]" initial={{ width: 0 }} animate={{ width: `${Math.max(3, Math.min(100, state.progressPercent))}%` }} transition={{ duration: 0.6, ease: "easeOut" }} />
      </div>
      <p className="mt-1.5 text-xs text-slate-500 dark:text-[#8E95A8]">
        {remaining
          ? <>{state.expToNextLevel} XP to level {state.level + 1} · <span className="font-medium text-slate-700 dark:text-[#D5D9E4]">{remaining.name}</span> unlocks at level {remaining.unlockLevel}</>
          : "You've unlocked every companion. Amazing!"}
      </p>
    </div>
  );
}

export default function CompanionPicker() {
  const ctx = useCompanion();
  const reduced = useReducedMotion();
  const closeRef = useRef<HTMLButtonElement>(null);
  const open = !!ctx?.pickerOpen;

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => { clearTimeout(t); prev?.focus?.(); };
  }, [open]);

  if (!ctx) return null;
  const state = ctx.state;

  return (
    <AnimatePresence>
      {open && state ? (
        <motion.div
          key="picker"
          className="fixed inset-0 z-[110] flex items-end justify-center bg-black/35 sm:items-center sm:p-6 print:hidden"
          data-native-chrome
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => { if (e.target === e.currentTarget) ctx.setPickerOpen(false); }}
          onKeyDown={(e) => { if (e.key === "Escape") ctx.setPickerOpen(false); }}
        >
          <motion.div
            role="dialog"
            aria-modal
            aria-labelledby="companion-picker-title"
            initial={reduced ? { opacity: 0 } : { y: 40, opacity: 0 }}
            animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[28px] bg-[#F7F7F9] dark:bg-[#151826] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-[460px] sm:rounded-[28px] sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 id="companion-picker-title" className="text-lg font-semibold text-slate-900 dark:text-[#F0F2F8]">Companions</h2>
              <button ref={closeRef} type="button" onClick={() => ctx.setPickerOpen(false)} className="grid h-9 w-9 place-items-center rounded-full bg-black/5 dark:bg-white/10 text-slate-600 dark:text-[#B7BDCC]" aria-label="Close">
                <X className="h-[18px] w-[18px]" />
              </button>
            </div>
            <div className="mb-4 rounded-2xl bg-white dark:bg-[#1E2233] p-4 ring-1 ring-black/[0.04] dark:ring-white/5">
              <CompanionProgress state={state} />
            </div>
            <CompanionGrid
              state={state}
              selectedId={isCompanionId(state.selectedId) ? state.selectedId : ctx.companionId}
              onSelect={(id) => void ctx.select(id)}
            />
            <p className="mt-4 text-center text-xs text-slate-500 dark:text-[#8E95A8]">
              {state.role === "STUDENT" ? "Earn XP from classwork, CodeLab and Ohmward to level up and unlock more." : "Pick any companion. Your students unlock them as they level up."}
            </p>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
