"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";
import {
  canUseIteOwlWardrobe,
  getUnseenUnlockedOutfits,
} from "@/lib/ite-owl-wardrobe";
import { useIteOwlWardrobe } from "@/hooks/useIteOwlWardrobe";
import IteLazyOwl from "@/components/institute/ite/IteLazyOwl";
import IteOwlWardrobeModal from "@/components/institute/ite/IteOwlWardrobeModal";

interface IteOwlProfileTriggerProps {
  theme: InstituteTheme;
  instituteCode: string;
  userRole?: string;
  userId?: string | null;
  level: number | null;
}

export default function IteOwlProfileTrigger({
  theme,
  instituteCode,
  userRole = "STUDENT",
  userId,
  level,
}: IteOwlProfileTriggerProps) {
  const isAllowed = canUseIteOwlWardrobe(instituteCode, userRole);
  const [open, setOpen] = useState(false);
  const [wakeNonce, setWakeNonce] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  const {
    wardrobe,
    level: resolvedLevel,
    loaded,
    saving,
    saveWardrobe,
    acknowledgeUnlocks,
  } = useIteOwlWardrobe({
    enabled: isAllowed,
    userId,
    level,
  });

  // Return focus to the owl button when the wardrobe modal closes
  useEffect(() => {
    if (wasOpenRef.current && !open) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
    wasOpenRef.current = open;
  }, [open]);

  if (!isAllowed) return null;

  const effectiveLevel = resolvedLevel ?? level;
  const unseenUnlocks = loaded
    ? getUnseenUnlockedOutfits(effectiveLevel, wardrobe.seenUnlockIds)
    : [];
  const highestUnseen =
    unseenUnlocks.length > 0 ? unseenUnlocks[unseenUnlocks.length - 1] : null;

  return (
    <>
      <div className="relative flex flex-col items-end gap-2 shrink-0">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          onMouseEnter={() => setWakeNonce((n) => n + 1)}
          onFocus={() => setWakeNonce((n) => n + 1)}
          aria-label="Customize your owl"
          className="group relative flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 shadow-xs transition-transform duration-150 ease-out hover:-translate-y-0.5 hover:border-blue-400/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer motion-reduce:transition-none motion-reduce:transform-none"
        >
          <div className="h-12 w-12">
            <IteLazyOwl
              hatId={wardrobe.hatId}
              outfitId={wardrobe.outfitId}
              wakeNonce={wakeNonce}
            />
          </div>

          {/* Hover/focus "Customize" tooltip */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-white dark:text-slate-900 opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            Customize
          </span>
        </button>

        {/* One-time combined "New outfit unlocked" notice */}
        {highestUnseen && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/95 dark:bg-blue-950/60 px-3 py-2 text-xs text-blue-950 dark:text-blue-100 shadow-sm max-w-[260px]"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">
                {unseenUnlocks.length === 1
                  ? `New outfit unlocked: ${highestUnseen.name}`
                  : `${unseenUnlocks.length} new outfits unlocked!`}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void acknowledgeUnlocks(
                  unseenUnlocks.map((o) => o.id),
                  highestUnseen.id
                )
              }
              style={{ backgroundColor: theme.colors.primary }}
              className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-white hover:brightness-110 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              Equip
            </button>
            <button
              type="button"
              onClick={() =>
                void acknowledgeUnlocks(unseenUnlocks.map((o) => o.id))
              }
              aria-label="Dismiss outfit unlock notice"
              className="shrink-0 rounded-full p-0.5 text-blue-700 hover:bg-blue-200/60 dark:text-blue-300 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <IteOwlWardrobeModal
        open={open}
        onClose={() => setOpen(false)}
        theme={theme}
        level={effectiveLevel}
        savedWardrobe={wardrobe}
        saving={saving}
        onSave={saveWardrobe}
      />
    </>
  );
}
