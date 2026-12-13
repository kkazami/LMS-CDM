/**
 * ITE-only achievement & badge filtering helpers.
 *
 * The backend badge catalog (`GET /api/gamification/badges`) does not carry an
 * institute field or tag, so ITE hides explicitly-listed ICS-only coding
 * achievements (CodeLab and Python tracks) on the client.
 *
 * ICS and IBE callers receive the input array completely unchanged.
 */

export interface AchievementLike {
  id?: string | null;
  badgeRuleId?: string | null;
  isUnlocked?: boolean | null;
}

export interface AchievementSummary {
  unlockedCount: number;
  totalCount: number;
  progressPercent: number;
}

/**
 * Explicit list of ICS-only badge rule IDs from `BADGE_CATALOG`.
 * Covers CodeLab and Python coding achievements that do not apply to ITE.
 */
export const ICS_ONLY_ACHIEVEMENT_IDS = [
  'codelab-first',
  'codelab-track-complete',
  'codelab-polyglot',
  'codelab-master',
  'codelab-perfect-level',
  'python_novice',
  'codelab_first_solve',
  'codelab_hard_solver',
  'codelab_champion',
  'codelab_streak',
] as const;

function normalizeAchievementId(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;
  return trimmed.replace(/_/g, '-');
}

const ICS_ONLY_ID_SET = new Set<string>(
  ICS_ONLY_ACHIEVEMENT_IDS.map((id) => id.toLowerCase().replace(/_/g, '-')),
);

/**
 * Returns true if an achievement's `badgeRuleId` or `id` matches the explicit
 * ICS-only list (no fuzzy matching on titles or descriptions).
 */
export function isIcsOnlyAchievement(item: AchievementLike | null | undefined): boolean {
  if (!item) return false;
  const ruleId = normalizeAchievementId(item.badgeRuleId);
  if (ruleId && ICS_ONLY_ID_SET.has(ruleId)) return true;
  const id = normalizeAchievementId(item.id);
  if (id && ICS_ONLY_ID_SET.has(id)) return true;
  return false;
}

/**
 * Filters achievements/badges for the active institute.
 * - When `code === 'ite'`, removes explicit ICS-only items while preserving order.
 * - When `code` is `'ics'`, `'ibe'`, or anything else, returns `items` unchanged
 *   (same array reference and order).
 * - Safely returns `[]` for `null` or `undefined` inputs.
 */
export function filterAchievementsForInstitute<T extends AchievementLike>(
  code: string | null | undefined,
  items: readonly T[] | null | undefined,
): T[] {
  if (!Array.isArray(items)) return [];
  const normalizedCode = typeof code === 'string' ? code.trim().toLowerCase() : '';
  if (normalizedCode !== 'ite') {
    return items as T[];
  }
  return items.filter((item) => !isIcsOnlyAchievement(item));
}

/**
 * Computes unlocked count, total count, and rounded progress percentage
 * from a (filtered) achievements list.
 */
export function summarizeAchievements(
  items: readonly AchievementLike[] | null | undefined,
): AchievementSummary {
  if (!Array.isArray(items) || items.length === 0) {
    return { unlockedCount: 0, totalCount: 0, progressPercent: 0 };
  }
  const totalCount = items.length;
  const unlockedCount = items.filter((item) => Boolean(item?.isUnlocked)).length;
  const progressPercent = Math.round((unlockedCount / totalCount) * 100);
  return { unlockedCount, totalCount, progressPercent };
}
