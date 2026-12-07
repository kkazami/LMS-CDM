/** Fired by any feature after XP is granted so the ICS companion can check for unlocks. */
export const COMPANION_REFRESH_EVENT = "lms:companion-refresh";

export function notifyCompanionXp() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(COMPANION_REFRESH_EVENT));
}
