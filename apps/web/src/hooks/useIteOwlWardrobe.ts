"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  broadcastOwlWardrobeChange,
  DEFAULT_OWL_WARDROBE,
  OWL_WARDROBE_EVENT,
  readCachedOwlWardrobe,
  sanitizeOwlWardrobeSelection,
  writeCachedOwlWardrobe,
  type OwlOutfitId,
  type OwlWardrobeSelection,
} from "@/lib/ite-owl-wardrobe";

interface UseIteOwlWardrobeParams {
  enabled: boolean;
  userId?: string | null;
  level?: number | null;
}

export interface SaveWardrobeResult {
  ok: boolean;
  error?: string;
  schemaPending?: boolean;
}

export function useIteOwlWardrobe({
  enabled,
  userId,
  level,
}: UseIteOwlWardrobeParams) {
  const [wardrobe, setWardrobe] = useState<OwlWardrobeSelection>(DEFAULT_OWL_WARDROBE);
  const [resolvedLevel, setResolvedLevel] = useState<number | null>(
    typeof level === "number" && Number.isFinite(level) && level > 0 ? level : null
  );
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const migratedBrowserLookRef = useRef(false);

  useEffect(() => {
    if (typeof level === "number" && Number.isFinite(level) && level > 0) {
      setResolvedLevel(level);
    }
  }, [level]);

  // 1. Hydrate from localStorage cache immediately (never wipes saved outfit when level is 0/unknown)
  // 2. Fetch authoritative server wardrobe; if table exists and account has no saved look yet, upload cached look
  useEffect(() => {
    if (!enabled) return;

    const cached = readCachedOwlWardrobe(userId, level);
    if (cached) {
      setWardrobe(cached);
    }

    let cancelled = false;

    fetch("/api/ite/owl-wardrobe", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          wardrobe: OwlWardrobeSelection | null;
          level: number | null;
          schemaPending?: boolean;
        };
      })
      .then(async (data) => {
        if (cancelled || !data) return;

        if (typeof data.level === "number" && Number.isFinite(data.level) && data.level > 0) {
          setResolvedLevel(data.level);
        }

        const effectiveLevel =
          typeof data.level === "number" && data.level > 0 ? data.level : level;

        if (data.wardrobe) {
          // Server value wins
          const sanitized = sanitizeOwlWardrobeSelection(data.wardrobe, effectiveLevel, {
            enforceLevelWhenKnown: true,
          });
          setWardrobe(sanitized);
          writeCachedOwlWardrobe(userId, sanitized);
          broadcastOwlWardrobeChange(userId, sanitized);
          return;
        }

        // Table exists, account has no saved look yet -> upload browser's cached look if non-default
        if (
          !data.schemaPending &&
          cached &&
          !migratedBrowserLookRef.current &&
          (cached.hatId !== "none" ||
            cached.outfitId !== "none" ||
            cached.seenUnlockIds.length > 0)
        ) {
          migratedBrowserLookRef.current = true;
          const uploadPayload = sanitizeOwlWardrobeSelection(cached, effectiveLevel, {
            enforceLevelWhenKnown: true,
          });
          try {
            const putRes = await fetch("/api/ite/owl-wardrobe", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(uploadPayload),
            });
            if (putRes.ok && !cancelled) {
              const putData = (await putRes.json()) as { wardrobe?: OwlWardrobeSelection };
              if (putData.wardrobe) {
                const synced = sanitizeOwlWardrobeSelection(putData.wardrobe, effectiveLevel, {
                  enforceLevelWhenKnown: true,
                });
                setWardrobe(synced);
                writeCachedOwlWardrobe(userId, synced);
                broadcastOwlWardrobeChange(userId, synced);
              }
            }
          } catch {
            // Keep cached look silently if initial upload fails
          }
        }
      })
      .catch(() => {
        // Keep cached or default owl; never break dashboard
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, userId, level]);

  // Listen for live updates from other mounted owls on the same page
  useEffect(() => {
    if (!enabled) return;

    const uid = userId?.trim() || "anon";
    const onSync = (event: Event) => {
      const custom = event as CustomEvent<{
        userId?: string;
        selection?: OwlWardrobeSelection;
      }>;
      if (custom.detail?.userId === uid && custom.detail.selection) {
        setWardrobe(custom.detail.selection);
      }
    };

    window.addEventListener(OWL_WARDROBE_EVENT, onSync);
    return () => window.removeEventListener(OWL_WARDROBE_EVENT, onSync);
  }, [enabled, userId]);

  const saveWardrobe = useCallback(
    async (next: OwlWardrobeSelection): Promise<SaveWardrobeResult> => {
      setSaving(true);
      try {
        const res = await fetch("/api/ite/owl-wardrobe", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });

        const data = (await res.json().catch(() => ({}))) as {
          wardrobe?: OwlWardrobeSelection;
          error?: string;
          schemaPending?: boolean;
        };

        if (!res.ok) {
          return {
            ok: false,
            error: data.error || "Could not save your owl look. Please try again.",
          };
        }

        const saved = data.wardrobe
          ? sanitizeOwlWardrobeSelection(data.wardrobe, resolvedLevel, {
              enforceLevelWhenKnown: true,
            })
          : next;

        setWardrobe(saved);
        writeCachedOwlWardrobe(userId, saved);
        broadcastOwlWardrobeChange(userId, saved);

        return { ok: true, schemaPending: Boolean(data.schemaPending) };
      } catch {
        // Network failure: keep local cache updated so user sees feedback, but report failure
        return {
          ok: false,
          error: "Connection error — could not save to your account. Please try again.",
        };
      } finally {
        setSaving(false);
      }
    },
    [resolvedLevel, userId]
  );

  const acknowledgeUnlocks = useCallback(
    async (unlockIds: OwlOutfitId[], equipOutfitId?: OwlOutfitId) => {
      const mergedSeen = Array.from(
        new Set<OwlOutfitId>([...wardrobe.seenUnlockIds, ...unlockIds])
      );
      const next: OwlWardrobeSelection = {
        hatId: wardrobe.hatId,
        outfitId: equipOutfitId ?? wardrobe.outfitId,
        seenUnlockIds: mergedSeen,
      };
      // Update immediately so the notice dismisses cleanly and all owls sync
      setWardrobe(next);
      writeCachedOwlWardrobe(userId, next);
      broadcastOwlWardrobeChange(userId, next);
      await saveWardrobe(next);
    },
    [saveWardrobe, userId, wardrobe]
  );

  return {
    wardrobe,
    level: resolvedLevel,
    loaded,
    saving,
    saveWardrobe,
    acknowledgeUnlocks,
  };
}
