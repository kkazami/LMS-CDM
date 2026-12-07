export const COMPANION_IDS = [
  "pompom", "mochino", "sproutty", "nyanko", "berrybloom", "momo", "pudgemo", "frosti", "mochilune",
] as const;

export type CompanionId = (typeof COMPANION_IDS)[number];

export interface CompanionInfo {
  id: CompanionId;
  name: string;
  tagline: string;
  traits: readonly [string, string, string];
  /** Student level that unlocks it. Instructors have every companion. */
  unlockLevel: number;
  /** Soft brand colour for cards and chat accents. */
  accent: string;
  /** Darker tone with readable contrast on white. */
  ink: string;
}

export const COMPANIONS: readonly CompanionInfo[] = [
  { id: "pompom", name: "Pompom", tagline: "A little dumpling that never gives up!", traits: ["Loves snacks", "Always cheerful", "Believes in you!"], unlockLevel: 1, accent: "#F6C9C4", ink: "#8A4B45" },
  { id: "mochino", name: "Mochino", tagline: "A tiny blob of happiness!", traits: ["Loves people", "Always positive", "Spreads smiles"], unlockLevel: 3, accent: "#CFE3C2", ink: "#4D6B3E" },
  { id: "sproutty", name: "Sproutty", tagline: "A little sprout buddy that never gives up!", traits: ["Energetic", "Optimistic", "Always growing"], unlockLevel: 5, accent: "#CFE0B5", ink: "#4E6A30" },
  { id: "nyanko", name: "Nyanko", tagline: "A lazy little cat with big dreams!", traits: ["Loves napping", "Enjoys cuddles", "Dreams of the stars"], unlockLevel: 7, accent: "#D7DCEC", ink: "#4B5170" },
  { id: "berrybloom", name: "Berrybloom", tagline: "A little berry creature that spreads happiness!", traits: ["Loves berries", "Always cheerful", "Brings joy"], unlockLevel: 10, accent: "#F7C6CB", ink: "#9B3F48" },
  { id: "momo", name: "Momo", tagline: "A curious little star creature!", traits: ["Loves to explore", "Gets excited easily", "Shines with joy"], unlockLevel: 12, accent: "#F8E2A6", ink: "#80601A" },
  { id: "pudgemo", name: "Pudgemo", tagline: "A chubby penguin with a big heart!", traits: ["Kind and gentle", "Loves friends", "Always supportive"], unlockLevel: 15, accent: "#C9D6EE", ink: "#36406A" },
  { id: "frosti", name: "Frosti", tagline: "A tiny snow spirit that loves winter!", traits: ["Quiet and kind", "Makes everything cozy", "Spreads warmth"], unlockLevel: 18, accent: "#D3E1F5", ink: "#3E5B88" },
  { id: "mochilune", name: "Mochilune", tagline: "A sleepy moon bun that loves to nap!", traits: ["Always sleepy", "Soft and calm", "Dreams big"], unlockLevel: 20, accent: "#F6E3A8", ink: "#7A5A12" },
];

export const DEFAULT_COMPANION: CompanionId = "pompom";

export type CompanionRole = "STUDENT" | "INSTRUCTOR";

export function isCompanionId(value: unknown): value is CompanionId {
  return typeof value === "string" && (COMPANION_IDS as readonly string[]).includes(value);
}

export function companionInfo(id: CompanionId): CompanionInfo {
  return COMPANIONS.find((c) => c.id === id) ?? COMPANIONS[0];
}

export function isUnlocked(id: CompanionId, level: number, role: CompanionRole): boolean {
  return role === "INSTRUCTOR" || level >= companionInfo(id).unlockLevel;
}

export function unlockedCompanions(level: number, role: CompanionRole): CompanionId[] {
  return COMPANIONS.filter((c) => isUnlocked(c.id, level, role)).map((c) => c.id);
}

export function nextUnlock(level: number, role: CompanionRole): CompanionInfo | null {
  if (role === "INSTRUCTOR") return null;
  return COMPANIONS.find((c) => c.unlockLevel > level) ?? null;
}

/** Companions unlocked between two levels (exclusive → inclusive). */
export function unlockedBetween(fromLevel: number, toLevel: number): CompanionId[] {
  return COMPANIONS.filter((c) => c.unlockLevel > fromLevel && c.unlockLevel <= toLevel).map((c) => c.id);
}

/** The selected companion if it is still available, otherwise the default. */
export function resolveCompanion(selected: unknown, level: number, role: CompanionRole): CompanionId {
  return isCompanionId(selected) && isUnlocked(selected, level, role) ? selected : DEFAULT_COMPANION;
}
