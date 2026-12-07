"use client";

import { useState } from "react";
import { COMPANIONS, REACTIONS, type CompanionId, type ReactionId } from "@lms/companions";
import CompanionSprite, { type SpriteMode, type SpriteReaction } from "@/features/companion/CompanionSprite";

const MODES: SpriteMode[] = ["idle", "sleep", "thinking", "talking", "drag"];

export default function CompanionPreviewClient() {
  const [mode, setMode] = useState<SpriteMode>("idle");
  const [reactions, setReactions] = useState<Record<string, SpriteReaction | null>>({});
  const play = (id: CompanionId, reaction: ReactionId) =>
    setReactions((prev) => ({ ...prev, [id]: { id: reaction, nonce: Date.now() } }));
  const playAll = (reaction: ReactionId) => COMPANIONS.forEach((c) => play(c.id, reaction));

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-[#F0F2F8]">Companion preview</h1>
      <div className="flex flex-wrap gap-2">
        {MODES.map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${mode === m ? "bg-[var(--institute-accent,#FF7517)] text-white" : "bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-[#C9CEDB]"}`}>
            {m}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(REACTIONS) as ReactionId[]).map((r) => (
          <button key={r} type="button" onClick={() => playAll(r)} className="rounded-full bg-slate-100 dark:bg-white/5 px-3 py-1.5 text-sm text-slate-700 dark:text-[#C9CEDB]">
            {r}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {COMPANIONS.map((c) => (
          <div key={c.id} className="rounded-2xl bg-white dark:bg-[#1A1D27] p-4 flex flex-col items-center gap-2">
            <button type="button" onClick={() => play(c.id, "hop")} aria-label={`Play ${c.name}`}>
              <CompanionSprite id={c.id} size={132} mode={mode} reaction={reactions[c.id]} title={c.name} />
            </button>
            <p className="text-sm font-semibold text-slate-900 dark:text-[#F0F2F8]">{c.name} · Lv {c.unlockLevel}</p>
            <CompanionSprite id={c.id} size={56} silhouette still />
          </div>
        ))}
      </div>
    </div>
  );
}
