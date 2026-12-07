"use client";

import { isCompanionId } from "@lms/companions";
import { useCompanion } from "./CompanionProvider";
import { CompanionGrid, CompanionProgress } from "./CompanionPicker";

/** Companion collection for the achievements page (ICS only; renders nothing elsewhere). */
export default function CompanionsSection() {
  const ctx = useCompanion();
  if (!ctx?.state) return null;
  const state = ctx.state;
  return (
    <section aria-labelledby="companions-heading" className="rounded-3xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] p-6 shadow-xs space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="companions-heading" className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8B92A5]">Companions</h2>
          <p className="mt-0.5 text-base font-semibold text-slate-900 dark:text-[#F0F2F8]">Level up to unlock new friends</p>
        </div>
        <button type="button" onClick={() => ctx.openAssistant()} className="shrink-0 rounded-full bg-[var(--institute-accent,#FF7517)] px-4 py-2 text-xs font-semibold text-white active:scale-[0.98]">
          Chat
        </button>
      </div>
      <CompanionProgress state={state} />
      <div className="mx-auto max-w-[560px]">
        <CompanionGrid state={state} selectedId={isCompanionId(state.selectedId) ? state.selectedId : ctx.companionId} onSelect={(id) => void ctx.select(id)} size={80} />
      </div>
    </section>
  );
}
