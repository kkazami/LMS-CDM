import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BADGE_CRITERIA_MAP } from '../../apps/mobile/src/lib/badge-catalog';
import {
  ICS_ONLY_ACHIEVEMENT_IDS,
  filterAchievementsForInstitute,
  isIcsOnlyAchievement,
  summarizeAchievements,
} from '../../apps/mobile/src/lib/ite-achievements';

interface MockBadge {
  id: string;
  badgeRuleId: string;
  title: string;
  description: string;
  category: 'LEARNING' | 'STREAK' | 'EXCELLENCE' | 'LEVEL' | 'SPECIAL';
  isUnlocked: boolean;
}

function buildCatalogBadges(unlockedIds: ReadonlySet<string> = new Set()): MockBadge[] {
  const fromMobileMap: MockBadge[] = Object.values(BADGE_CRITERIA_MAP).map((entry) => ({
    id: entry.id,
    badgeRuleId: entry.id,
    title: entry.name,
    description: entry.description,
    category: entry.category,
    isUnlocked: unlockedIds.has(entry.id),
  }));

  return [
    ...fromMobileMap,
    {
      id: 'secret-midnight',
      badgeRuleId: 'secret-midnight',
      title: '???',
      description: 'A mysterious badge earned at an unusual hour.',
      category: 'SPECIAL',
      isUnlocked: unlockedIds.has('secret-midnight'),
    },
  ];
}

const EXPECTED_ICS_ONLY_IDS = new Set<string>(ICS_ONLY_ACHIEVEMENT_IDS);

test('ITE hides every ICS-only achievement including Code Curious and preserves all general items in exact order', () => {
  const allBadges = buildCatalogBadges(new Set(['first-day', 'codelab-first']));
  const iteBadges = filterAchievementsForInstitute('ite', allBadges);

  // Code Curious and every other ICS-only badge must be removed
  assert.ok(allBadges.some((b) => b.id === 'codelab-first' && b.title === 'Code Curious'));
  for (const icsId of ICS_ONLY_ACHIEVEMENT_IDS) {
    assert.equal(
      iteBadges.some((b) => b.id === icsId || b.badgeRuleId === icsId),
      false,
      `Expected ICS-only badge "${icsId}" to be hidden for ITE`,
    );
  }

  // Every non-ICS badge (34 GENERAL + 1 UNSURE `first_successful_boot`) remains in the exact same order
  const expectedRemaining = allBadges.filter((b) => !EXPECTED_ICS_ONLY_IDS.has(b.id));
  assert.deepEqual(iteBadges, expectedRemaining);
  assert.equal(iteBadges.length, 35);
  assert.equal(allBadges.length - iteBadges.length, 10);

  // Case-insensitive institute code handling
  assert.deepEqual(filterAchievementsForInstitute('ITE', allBadges), expectedRemaining);
});

test('ICS receives the exact list completely unchanged including Code Curious', () => {
  const allBadges = buildCatalogBadges(new Set(['codelab-first', 'first-day']));
  const icsBadges = filterAchievementsForInstitute('ics', allBadges);

  assert.equal(icsBadges, allBadges);
  assert.equal(icsBadges.length, 45);
  assert.ok(icsBadges.some((b) => b.id === 'codelab-first' && b.title === 'Code Curious'));
});

test('IBE receives the exact list completely unchanged', () => {
  const allBadges = buildCatalogBadges(new Set(['first-day']));
  const ibeBadges = filterAchievementsForInstitute('ibe', allBadges);

  assert.equal(ibeBadges, allBadges);
  assert.equal(ibeBadges.length, 45);
  assert.ok(ibeBadges.some((b) => b.id === 'codelab-first' && b.title === 'Code Curious'));
});

test('ITE counts and progress totals are computed strictly from the filtered list', () => {
  const sample: MockBadge[] = [
    {
      id: 'first-day',
      badgeRuleId: 'first-day',
      title: 'Welcome!',
      description: 'Logged in for the very first time.',
      category: 'SPECIAL',
      isUnlocked: true,
    },
    {
      id: 'first-submission',
      badgeRuleId: 'first-submission',
      title: 'First Step',
      description: 'Submitted your first assignment.',
      category: 'LEARNING',
      isUnlocked: false,
    },
    {
      id: 'codelab-first',
      badgeRuleId: 'codelab-first',
      title: 'Code Curious',
      description: 'Completed your first CodeLab level.',
      category: 'LEARNING',
      isUnlocked: false,
    },
    {
      id: 'python_novice',
      badgeRuleId: 'python_novice',
      title: 'Python Novice',
      description: 'Complete a CodeLab activity in Python.',
      category: 'LEARNING',
      isUnlocked: true,
    },
  ];

  // Unfiltered (ICS/IBE): 2 of 4 unlocked = 50%
  assert.deepEqual(summarizeAchievements(filterAchievementsForInstitute('ics', sample)), {
    unlockedCount: 2,
    totalCount: 4,
    progressPercent: 50,
  });

  // Filtered (ITE): only first-day (unlocked) and first-submission (locked) => 1 of 2 = 50%,
  // and locked/unlocked ICS badges are excluded from totalCount and unlockedCount.
  const iteFiltered = filterAchievementsForInstitute('ite', sample);
  assert.deepEqual(summarizeAchievements(iteFiltered), {
    unlockedCount: 1,
    totalCount: 2,
    progressPercent: 50,
  });

  // When all remaining ITE badges are unlocked, ITE reaches 100% even if ICS badges are locked
  const allIteUnlocked = sample.map((b) =>
    b.id === 'first-submission' ? { ...b, isUnlocked: true } : b,
  );
  assert.deepEqual(
    summarizeAchievements(filterAchievementsForInstitute('ite', allIteUnlocked)),
    {
      unlockedCount: 2,
      totalCount: 2,
      progressPercent: 100,
    },
  );
});

test('uses explicit IDs rather than fuzzy title matching', () => {
  // A hypothetical general badge whose title contains "Code" is NOT hidden
  assert.equal(
    isIcsOnlyAchievement({
      id: 'general-dress-code-honor',
      badgeRuleId: 'general-dress-code-honor',
      isUnlocked: false,
    }),
    false,
  );

  // Matches when the API sends a DB row UUID in `id` and the catalog slug in `badgeRuleId`
  assert.equal(
    isIcsOnlyAchievement({
      id: 'clx999999999999999999',
      badgeRuleId: 'codelab-first',
      isUnlocked: false,
    }),
    true,
  );
});

test('empty, null, and undefined inputs do not crash', () => {
  assert.deepEqual(filterAchievementsForInstitute('ite', []), []);
  assert.deepEqual(filterAchievementsForInstitute('ite', null), []);
  assert.deepEqual(filterAchievementsForInstitute('ite', undefined), []);
  assert.deepEqual(filterAchievementsForInstitute('ics', null), []);
  assert.deepEqual(filterAchievementsForInstitute('ibe', undefined), []);
  assert.deepEqual(filterAchievementsForInstitute(null, []), []);
  assert.deepEqual(filterAchievementsForInstitute(undefined, undefined), []);

  assert.deepEqual(summarizeAchievements([]), {
    unlockedCount: 0,
    totalCount: 0,
    progressPercent: 0,
  });
  assert.deepEqual(summarizeAchievements(null), {
    unlockedCount: 0,
    totalCount: 0,
    progressPercent: 0,
  });
  assert.deepEqual(summarizeAchievements(undefined), {
    unlockedCount: 0,
    totalCount: 0,
    progressPercent: 0,
  });
});
