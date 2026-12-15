import type { StorageLike } from "./ite-chatbot-drag";

export type OwlRarity =
  | "free"
  | "common"
  | "uncommon"
  | "rare"
  | "epic"
  | "legendary"
  | "mythical";

export type OwlHatId =
  | "none"
  | "graduation-cap"
  | "beanie"
  | "baseball-cap"
  | "party-hat"
  | "straw-hat"
  | "headphones"
  | "chef-hat"
  | "sleep-cap"
  | "flower-crown"
  | "hard-hat";

export type OwlOutfitId =
  | "none"
  | "campus-hoodie"
  | "study-scholar"
  | "code-ranger"
  | "arcane-professor"
  | "golden-guardian"
  | "celestial-sage";

export interface OwlHatDefinition {
  id: OwlHatId;
  name: string;
  rarity: "free";
  rarityLabel: "Free";
  description: string;
}

export interface OwlOutfitDefinition {
  id: OwlOutfitId;
  name: string;
  requiredLevel: number;
  rarity: OwlRarity;
  rarityLabel: string;
  description: string;
}

export interface OwlWardrobeSelection {
  hatId: OwlHatId;
  outfitId: OwlOutfitId;
  seenUnlockIds: OwlOutfitId[];
}

export const OWL_WARDROBE_VERSION = 1;
export const OWL_WARDROBE_MAX_LEVEL = 30;
export const OWL_WARDROBE_EVENT = "ite:owl-wardrobe-change";

export const DEFAULT_OWL_WARDROBE: OwlWardrobeSelection = {
  hatId: "none",
  outfitId: "none",
  seenUnlockIds: [],
};

export const OWL_HATS: readonly OwlHatDefinition[] = [
  { id: "none", name: "None", rarity: "free", rarityLabel: "Free", description: "Natural tufted owl." },
  { id: "graduation-cap", name: "Graduation Cap", rarity: "free", rarityLabel: "Free", description: "Classic mortarboard with gold tassel." },
  { id: "beanie", name: "Beanie", rarity: "free", rarityLabel: "Free", description: "Cozy ribbed knit beanie." },
  { id: "baseball-cap", name: "Baseball Cap", rarity: "free", rarityLabel: "Free", description: "Sporty ITE blue cap." },
  { id: "party-hat", name: "Party Hat", rarity: "free", rarityLabel: "Free", description: "Festive striped cone with pom-pom." },
  { id: "straw-hat", name: "Straw Hat", rarity: "free", rarityLabel: "Free", description: "Sunny woven hat with ribbon band." },
  { id: "headphones", name: "Headphones", rarity: "free", rarityLabel: "Free", description: "Over-ear study headphones." },
  { id: "chef-hat", name: "Chef Hat", rarity: "free", rarityLabel: "Free", description: "Puffy pleated toque." },
  { id: "sleep-cap", name: "Sleep Cap", rarity: "free", rarityLabel: "Free", description: "Droopy starry nightcap." },
  { id: "flower-crown", name: "Flower Crown", rarity: "free", rarityLabel: "Free", description: "Woven blossoms and leaves." },
  { id: "hard-hat", name: "Hard Hat", rarity: "free", rarityLabel: "Free", description: "Bright yellow safety helmet." },
] as const;

export const OWL_OUTFITS: readonly OwlOutfitDefinition[] = [
  {
    id: "none",
    name: "None",
    requiredLevel: 0,
    rarity: "free",
    rarityLabel: "Free",
    description: "Classic ITE blue feathers.",
  },
  {
    id: "campus-hoodie",
    name: "Campus Hoodie",
    requiredLevel: 5,
    rarity: "common",
    rarityLabel: "Common",
    description: "Navy hoodie with front pocket and drawstrings.",
  },
  {
    id: "study-scholar",
    name: "Study Scholar",
    requiredLevel: 10,
    rarity: "uncommon",
    rarityLabel: "Uncommon",
    description: "Sweater vest, crisp collar, red bow tie, and a small book under one wing.",
  },
  {
    id: "code-ranger",
    name: "Code Ranger",
    requiredLevel: 15,
    rarity: "rare",
    rarityLabel: "Rare",
    description: "Tech jacket with glowing cyan seams and a small laptop.",
  },
  {
    id: "arcane-professor",
    name: "Arcane Professor",
    requiredLevel: 20,
    rarity: "epic",
    rarityLabel: "Epic",
    description: "Deep purple robe with gold trim, floating open book, and slow sparkles.",
  },
  {
    id: "golden-guardian",
    name: "Golden Guardian",
    requiredLevel: 25,
    rarity: "legendary",
    rarityLabel: "Legendary",
    description: "Gold chest armor, flowing crimson cape, and a soft gold glow.",
  },
  {
    id: "celestial-sage",
    name: "Celestial Sage",
    requiredLevel: 30,
    rarity: "mythical",
    rarityLabel: "Mythical",
    description: "Starfield cloak, phoenix-like energy wings, orbiting stars, and a shifting aura.",
  },
] as const;

const VALID_HAT_IDS = new Set<string>(OWL_HATS.map((h) => h.id));
const VALID_OUTFIT_IDS = new Set<string>(OWL_OUTFITS.map((o) => o.id));
const OUTFIT_MAP = new Map<OwlOutfitId, OwlOutfitDefinition>(
  OWL_OUTFITS.map((o) => [o.id, o])
);

export function canUseIteOwlWardrobe(
  instituteCode: string | null | undefined,
  userRole: string | null | undefined
): boolean {
  if (!instituteCode || !userRole) return false;
  return (
    instituteCode.trim().toLowerCase() === "ite" &&
    userRole.trim().toUpperCase() === "STUDENT"
  );
}

export function isValidOwlHatId(value: unknown): value is OwlHatId {
  return typeof value === "string" && VALID_HAT_IDS.has(value);
}

export function isValidOwlOutfitId(value: unknown): value is OwlOutfitId {
  return typeof value === "string" && VALID_OUTFIT_IDS.has(value);
}

export function getOwlOutfitById(id: OwlOutfitId): OwlOutfitDefinition {
  return OUTFIT_MAP.get(id) ?? OWL_OUTFITS[0];
}

/**
 * Returns whether an outfit is unlocked at the given level.
 * If level is null/undefined/NaN/negative, only free items (requiredLevel === 0) are unlocked.
 */
export function isOutfitUnlockedAtLevel(
  outfitId: OwlOutfitId,
  level: number | null | undefined
): boolean {
  const def = getOwlOutfitById(outfitId);
  if (def.requiredLevel <= 0) return true;
  if (typeof level !== "number" || !Number.isFinite(level) || level <= 0) {
    return false;
  }
  return level >= def.requiredLevel;
}

/**
 * Returns all non-"none" outfits unlocked at the student's real level.
 */
export function getUnlockedOutfitsForLevel(
  level: number | null | undefined
): OwlOutfitDefinition[] {
  return OWL_OUTFITS.filter(
    (o) => o.id !== "none" && isOutfitUnlockedAtLevel(o.id, level)
  );
}

/**
 * Returns the next locked outfit and progress percentage toward it (capped at level 30).
 */
export function getNextOutfitUnlockProgress(level: number | null | undefined): {
  currentLevel: number;
  nextOutfit: OwlOutfitDefinition | null;
  progressPercent: number;
  levelsRemaining: number;
} {
  const safeLevel =
    typeof level === "number" && Number.isFinite(level) && level > 0
      ? Math.floor(level)
      : 0;

  const nextOutfit =
    OWL_OUTFITS.find((o) => o.requiredLevel > 0 && safeLevel < o.requiredLevel) ?? null;

  if (!nextOutfit) {
    return {
      currentLevel: safeLevel,
      nextOutfit: null,
      progressPercent: 100,
      levelsRemaining: 0,
    };
  }

  const prevThreshold = Math.max(0, nextOutfit.requiredLevel - 5);
  const span = Math.max(1, nextOutfit.requiredLevel - prevThreshold);
  const ratio = Math.min(1, Math.max(0, (safeLevel - prevThreshold) / span));

  return {
    currentLevel: safeLevel,
    nextOutfit,
    progressPercent: Math.round(ratio * 100),
    levelsRemaining: Math.max(0, nextOutfit.requiredLevel - safeLevel),
  };
}

/**
 * Computes newly unlocked outfits that have not yet been acknowledged in `seenUnlockIds`.
 * If a student already passed several levels, returns all unseen unlocked outfits together
 * so the UI shows ONE combined notice.
 */
export function getUnseenUnlockedOutfits(
  level: number | null | undefined,
  seenUnlockIds: readonly string[]
): OwlOutfitDefinition[] {
  const seen = new Set(seenUnlockIds);
  return getUnlockedOutfitsForLevel(level).filter((o) => !seen.has(o.id));
}

/**
 * Validates a wardrobe payload.
 * IMPORTANT: When `enforceLevel` is true (e.g. server save or known positive level),
 * locked outfits fall back to "none". When `level` is null/undefined/0 (missing or failed to load),
 * we preserve a valid saved outfit ID so a missing/0 level NEVER erases or overwrites a saved look.
 */
export function sanitizeOwlWardrobeSelection(
  raw: Partial<{ hatId: unknown; outfitId: unknown; seenUnlockIds: unknown }> | null | undefined,
  level: number | null | undefined,
  options: { enforceLevelWhenKnown?: boolean } = {}
): OwlWardrobeSelection {
  const hatId: OwlHatId = isValidOwlHatId(raw?.hatId) ? raw.hatId : "none";
  let outfitId: OwlOutfitId = isValidOwlOutfitId(raw?.outfitId) ? raw.outfitId : "none";

  const hasReliableLevel =
    typeof level === "number" && Number.isFinite(level) && level > 0;

  if (options.enforceLevelWhenKnown && hasReliableLevel && !isOutfitUnlockedAtLevel(outfitId, level)) {
    outfitId = "none";
  }

  const seenUnlockIds: OwlOutfitId[] = Array.isArray(raw?.seenUnlockIds)
    ? Array.from(
        new Set(
          raw.seenUnlockIds.filter(
            (id): id is OwlOutfitId => isValidOwlOutfitId(id) && id !== "none"
          )
        )
      )
    : [];

  return { hatId, outfitId, seenUnlockIds };
}

export function buildOwlWardrobeStorageKey(userId: string | null | undefined): string {
  const uid = userId?.trim() || "anon";
  return `ite-owl-wardrobe:v${OWL_WARDROBE_VERSION}:${uid}`;
}

export function readCachedOwlWardrobe(
  userId: string | null | undefined,
  level: number | null | undefined,
  storage?: StorageLike | null
): OwlWardrobeSelection | null {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    if (!target) return null;

    const raw = target.getItem(buildOwlWardrobeStorageKey(userId));
    if (!raw) return null;

    const parsed = JSON.parse(raw) as {
      version?: number;
      hatId?: unknown;
      outfitId?: unknown;
      seenUnlockIds?: unknown;
    };
    if (!parsed || typeof parsed !== "object") return null;

    // Never wipe a cached outfit when level is unknown or 0; only validate known positive levels
    return sanitizeOwlWardrobeSelection(parsed, level, { enforceLevelWhenKnown: true });
  } catch {
    return null;
  }
}

export function writeCachedOwlWardrobe(
  userId: string | null | undefined,
  selection: OwlWardrobeSelection,
  storage?: StorageLike | null
): void {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    if (!target) return;

    target.setItem(
      buildOwlWardrobeStorageKey(userId),
      JSON.stringify({
        version: OWL_WARDROBE_VERSION,
        hatId: selection.hatId,
        outfitId: selection.outfitId,
        seenUnlockIds: selection.seenUnlockIds,
      })
    );
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function broadcastOwlWardrobeChange(
  userId: string | null | undefined,
  selection: OwlWardrobeSelection
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(OWL_WARDROBE_EVENT, {
      detail: { userId: userId?.trim() || "anon", selection },
    })
  );
}
