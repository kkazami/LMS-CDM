"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { companionInfo, isCompanionId, type CompanionId } from "@lms/companions";
import { fireLevelUpConfetti } from "@/lib/confetti";
import CompanionSprite from "./CompanionSprite";
import { useCompanion } from "./CompanionProvider";

/** Celebrates companions unlocked since the student last looked, one at a time. */
export default function UnlockCelebration() {
  const ctx = useCompanion();
  const reduced = useReducedMotion();
  const [queue, setQueue] = useState<CompanionId[]>([]);
  const primary = useRef<HTMLButtonElement>(null);
  const newly = ctx?.state?.newlyUnlocked;

  useEffect(() => {
    if (!newly?.length) return;
    const ids = newly.filter(isCompanionId);
    if (ids.length) setQueue(ids);
  }, [newly]);

  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const info = companionInfo(current);
    const t = window.setTimeout(() => { fireLevelUpConfetti(info.accent); primary.current?.focus(); }, 250);
    return () => clearTimeout(t);
  }, [current]);

  if (!ctx) return null;

  const advance = (choose: boolean) => {
    if (choose && current) void ctx.select(current);
    const rest = queue.slice(1);
    setQueue(rest);
    if (!rest.length) void ctx.markSeen();
  };

  const info = current ? companionInfo(current) : null;

  return (
    <AnimatePresence>
      {current && info && !ctx.assistantOpen ? (
        <motion.div
          key={current}
          className="fixed inset-0 z-[120] grid place-items-center bg-black/40 p-6 print:hidden"
          data-native-chrome
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onKeyDown={(e) => { if (e.key === "Escape") advance(false); }}
        >
          <motion.div
            role="alertdialog"
            aria-modal
            aria-labelledby="unlock-title"
            aria-describedby="unlock-desc"
            initial={reduced ? { opacity: 0 } : { scale: 0.85, opacity: 0, y: 20 }}
            animate={reduced ? { opacity: 1 } : { scale: 1, opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { scale: 0.92, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
            className="w-full max-w-[340px] overflow-hidden rounded-[28px] bg-white dark:bg-[#1A1E2E] text-center shadow-2xl"
          >
            <div className="relative px-6 pb-2 pt-7" style={{ background: `linear-gradient(180deg, ${info.accent}66 0%, transparent 100%)` }}>
              <p className="text-xs font-semibold uppercase tracking-[0.12em]" style={{ color: info.ink }}>New companion</p>
              <div className="mx-auto mt-2 w-fit">
                <CompanionSprite id={current} size={136} reaction={{ id: "celebrate", nonce: queue.length }} />
              </div>
            </div>
            <div className="px-6 pb-6">
              <h2 id="unlock-title" className="text-xl font-semibold text-slate-900 dark:text-[#F0F2F8]">{info.name} joined you!</h2>
              <p id="unlock-desc" className="mt-1 text-sm text-slate-500 dark:text-[#8E95A8]">
                {info.tagline} Unlocked at level {info.unlockLevel}.
              </p>
              <div className="mt-5 grid gap-2">
                <button ref={primary} type="button" onClick={() => advance(true)} className="h-11 rounded-full bg-[var(--institute-accent,#FF7517)] text-sm font-semibold text-white active:scale-[0.98]">
                  Switch to {info.name}
                </button>
                <button type="button" onClick={() => advance(false)} className="h-11 rounded-full text-sm font-semibold text-slate-600 dark:text-[#B7BDCC] hover:bg-slate-100 dark:hover:bg-white/5">
                  {queue.length > 1 ? "Next" : "Maybe later"}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
