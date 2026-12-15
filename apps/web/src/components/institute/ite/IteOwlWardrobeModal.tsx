"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Lock, RotateCcw, Sparkles, X } from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import {
  getNextOutfitUnlockProgress,
  getOwlOutfitById,
  isOutfitUnlockedAtLevel,
  OWL_HATS,
  OWL_OUTFITS,
  type OwlHatId,
  type OwlOutfitId,
  type OwlRarity,
  type OwlWardrobeSelection,
} from "@/lib/ite-owl-wardrobe";
import type { SaveWardrobeResult } from "@/hooks/useIteOwlWardrobe";
import IteLazyOwl from "@/components/institute/ite/IteLazyOwl";
import { OwlCosmeticThumbnail } from "@/components/institute/ite/IteOwlCosmetics";

interface IteOwlWardrobeModalProps {
  open: boolean;
  onClose: () => void;
  theme: InstituteTheme;
  level: number | null;
  savedWardrobe: OwlWardrobeSelection;
  saving: boolean;
  onSave: (next: OwlWardrobeSelection) => Promise<SaveWardrobeResult>;
}

function rarityBadgeClasses(rarity: OwlRarity): string {
  switch (rarity) {
    case "common":
      return "bg-slate-200/80 text-slate-800 dark:bg-slate-700/70 dark:text-slate-200";
    case "uncommon":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300";
    case "rare":
      return "bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300";
    case "epic":
      return "bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300";
    case "legendary":
      return "bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300";
    case "mythical":
      return "bg-gradient-to-r from-rose-600 to-violet-600 text-white";
    default:
      return "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300";
  }
}

export default function IteOwlWardrobeModal({
  open,
  onClose,
  theme,
  level,
  savedWardrobe,
  saving,
  onSave,
}: IteOwlWardrobeModalProps) {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<"hats" | "outfits">("hats");
  const [draftHat, setDraftHat] = useState<OwlHatId>(savedWardrobe.hatId);
  const [draftOutfit, setDraftOutfit] = useState<OwlOutfitId>(savedWardrobe.outfitId);
  const [saveError, setSaveError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Reset draft to saved look whenever the modal opens (closing without saving discards edits)
  useEffect(() => {
    if (open) {
      setDraftHat(savedWardrobe.hatId);
      setDraftOutfit(savedWardrobe.outfitId);
      setSaveError(null);
    }
  }, [open, savedWardrobe.hatId, savedWardrobe.outfitId]);

  useDialogA11y(open, onClose, dialogRef, { autoFocus: true });

  if (!open || !mounted) return null;

  const isPreviewLocked =
    draftOutfit !== "none" && !isOutfitUnlockedAtLevel(draftOutfit, level);
  const lockedDef = isPreviewLocked ? getOwlOutfitById(draftOutfit) : null;
  const unlockProgress = getNextOutfitUnlockProgress(level);
  const hasChanges =
    draftHat !== savedWardrobe.hatId || draftOutfit !== savedWardrobe.outfitId;

  const handleSaveClick = async () => {
    if (isPreviewLocked || saving) return;
    setSaveError(null);
    const result = await onSave({
      hatId: draftHat,
      outfitId: draftOutfit,
      seenUnlockIds: savedWardrobe.seenUnlockIds,
    });
    if (result.ok) {
      onClose();
    } else {
      setSaveError(result.error || "Could not save your owl look.");
    }
  };

  const handleReset = () => {
    setDraftHat("none");
    setDraftOutfit("none");
    setSaveError(null);
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4">
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
      />

      {/* Modal (desktop) / Bottom sheet (<640px) */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ite-owl-wardrobe-title"
        tabIndex={-1}
        className="relative z-10 flex w-full sm:max-w-3xl max-h-[90dvh] sm:max-h-[min(86dvh,680px)] flex-col overflow-hidden rounded-t-[24px] sm:rounded-2xl bg-white dark:bg-[#161B27] border-t sm:border border-slate-200 dark:border-white/10 shadow-2xl"
      >
        {/* Mobile drag-handle look */}
        <div className="flex justify-center pt-2 pb-0.5 sm:hidden shrink-0" aria-hidden="true">
          <span className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200/80 dark:border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5" style={{ color: theme.colors.primary }} aria-hidden="true" />
            <h2
              id="ite-owl-wardrobe-title"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              Owl Wardrobe
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Owl Wardrobe"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        {/* Main body: Left live preview, Right item grid */}
        <div className="min-h-0 flex-1 overflow-y-auto sm:overflow-hidden grid grid-cols-1 sm:grid-cols-[240px_1fr]">
          {/* Left: Live Owl Preview + Level & Progress */}
          <div className="flex flex-col items-center justify-between gap-4 p-5 bg-slate-50/80 dark:bg-[#121622] border-b sm:border-b-0 sm:border-r border-slate-200/80 dark:border-white/10">
            <div className="flex flex-col items-center text-center w-full">
              <div className="relative flex h-36 w-36 items-center justify-center rounded-3xl bg-white dark:bg-[#1A2030] border border-slate-200/80 dark:border-white/10 shadow-xs">
                <div className="h-28 w-28">
                  <IteLazyOwl hatId={draftHat} outfitId={draftOutfit} />
                </div>
                {isPreviewLocked && (
                  <span className="absolute -bottom-2.5 inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700/60 shadow-xs">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Preview only
                  </span>
                )}
              </div>

              <div className="mt-5 w-full space-y-2 text-left">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {level !== null ? `Level ${unlockProgress.currentLevel}` : "Level unavailable"}
                  </span>
                  {unlockProgress.nextOutfit ? (
                    <span className="text-slate-600 dark:text-slate-400">
                      Next: Lv {unlockProgress.nextOutfit.requiredLevel}
                    </span>
                  ) : (
                    <span className="font-semibold text-blue-700 dark:text-blue-400">
                      Max Tier Unlocked
                    </span>
                  )}
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${unlockProgress.progressPercent}%`,
                      backgroundColor: theme.colors.primary,
                    }}
                  />
                </div>

                {unlockProgress.nextOutfit ? (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {level !== null
                      ? `${unlockProgress.levelsRemaining} more ${unlockProgress.levelsRemaining === 1 ? "level" : "levels"} to unlock ${unlockProgress.nextOutfit.name}.`
                      : "Only free hats can be saved while level data is loading."}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    All outfits unlocked through Level 30!
                  </p>
                )}
              </div>
            </div>

            {isPreviewLocked && lockedDef && (
              <p className="w-full rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                <strong>{lockedDef.name}</strong> unlocks at Level {lockedDef.requiredLevel}. Pick an unlocked outfit to save.
              </p>
            )}
          </div>

          {/* Right: Tabs + Item Grid */}
          <div className="flex min-h-0 flex-col">
            <div
              role="tablist"
              aria-label="Wardrobe categories"
              className="flex shrink-0 gap-2 px-5 pt-4 pb-3 border-b border-slate-100 dark:border-white/10"
            >
              {(["hats", "outfits"] as const).map((tab) => {
                const selected = activeTab === tab;
                return (
                  <button
                    key={tab}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab)}
                    style={selected ? { backgroundColor: theme.colors.primary } : undefined}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      selected
                        ? "text-white shadow-xs"
                        : "bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/15"
                    }`}
                  >
                    {tab === "hats" ? `Hats (${OWL_HATS.length - 1})` : `Outfits (${OWL_OUTFITS.length - 1})`}
                  </button>
                );
              })}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
              {activeTab === "hats" ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {OWL_HATS.map((hat) => {
                    const selected = draftHat === hat.id;
                    return (
                      <button
                        key={hat.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setDraftHat(hat.id);
                          setSaveError(null);
                        }}
                        className={`relative flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                          selected
                            ? "border-blue-600 dark:border-blue-400 bg-blue-50/70 dark:bg-blue-950/30"
                            : "border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1A2030] hover:border-blue-400/60"
                        }`}
                      >
                        {selected && (
                          <span
                            className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full text-white"
                            style={{ backgroundColor: theme.colors.primary }}
                            aria-hidden="true"
                          >
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                        <OwlCosmeticThumbnail hatId={hat.id} />
                        <span className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                          {hat.name}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${rarityBadgeClasses(hat.rarity)}`}>
                          {hat.rarityLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {OWL_OUTFITS.map((outfit) => {
                    const selected = draftOutfit === outfit.id;
                    const unlocked = isOutfitUnlockedAtLevel(outfit.id, level);
                    return (
                      <button
                        key={outfit.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setDraftOutfit(outfit.id);
                          setSaveError(null);
                        }}
                        className={`relative flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                          selected
                            ? "border-blue-600 dark:border-blue-400 bg-blue-50/70 dark:bg-blue-950/30"
                            : "border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1A2030] hover:border-blue-400/60"
                        } ${!unlocked ? "opacity-85" : ""}`}
                      >
                        {selected && (
                          <span
                            className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full text-white"
                            style={{ backgroundColor: theme.colors.primary }}
                            aria-hidden="true"
                          >
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                        {!unlocked && (
                          <span
                            className="absolute left-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                            aria-hidden="true"
                          >
                            <Lock className="h-3 w-3" />
                          </span>
                        )}
                        <OwlCosmeticThumbnail outfitId={outfit.id} />
                        <span className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                          {outfit.name}
                        </span>
                        <div className="flex flex-wrap items-center justify-center gap-1">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${rarityBadgeClasses(outfit.rarity)}`}>
                            {outfit.rarityLabel}
                          </span>
                          {!unlocked && (
                            <span className="rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-300">
                              Reach Level {outfit.requiredLevel}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="shrink-0 border-t border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#161B27] px-5 py-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
          {saveError && (
            <p role="alert" className="mb-2 text-xs font-medium text-rose-600 dark:text-rose-400">
              {saveError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleReset}
              disabled={saving || (draftHat === "none" && draftOutfit === "none")}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset to default
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => void handleSaveClick()}
                disabled={saving || isPreviewLocked || !hasChanges}
                style={{ backgroundColor: theme.colors.primary }}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
