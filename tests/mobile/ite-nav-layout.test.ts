import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  ITE_NAV_CIRCLE_SIZE,
  ITE_NAV_LIFT,
  ITE_NAV_OWL_GAP,
  ITE_NAV_PILL_HEIGHT,
  computeFloatingTabBarMetrics,
  reduceIteNavExpanded,
} from '../../apps/mobile/src/lib/ite-nav-layout';
import {
  ITE_OWL_SIZE,
  clampOwlPosition,
  computeOwlBounds,
  spotToCoordinates,
} from '../../apps/mobile/src/lib/ite-owl-geometry';

test('reduceIteNavExpanded keeps pill open on tab selection, outside tap, and More sheet, and collapses only on toggle or Android back', () => {
  // Toggle opens and closes
  assert.deepEqual(reduceIteNavExpanded(false, 'toggle'), { expanded: true, consumed: true });
  assert.deepEqual(reduceIteNavExpanded(true, 'toggle'), { expanded: false, consumed: true });

  // Tab selection, outside tap, and More sheet leave state unchanged
  for (const action of ['tabSelected', 'outsideTap', 'moreSheetOpened'] as const) {
    assert.deepEqual(reduceIteNavExpanded(true, action), { expanded: true, consumed: false });
    assert.deepEqual(reduceIteNavExpanded(false, action), { expanded: false, consumed: false });
  }

  // Android back collapses only when expanded
  assert.deepEqual(reduceIteNavExpanded(true, 'androidBack'), { expanded: false, consumed: true });
  assert.deepEqual(reduceIteNavExpanded(false, 'androidBack'), { expanded: false, consumed: false });
});

test('ITE clearance adapts between collapsed circle and expanded pill while ICS and IBE stay byte-for-byte unchanged', () => {
  for (const insetBottom of [0, 16, 34]) {
    const iteCollapsed = computeFloatingTabBarMetrics('ite', insetBottom, 1, false);
    const iteExpanded = computeFloatingTabBarMetrics('ite', insetBottom, 1, true);
    const bottomAnchor = Math.max(insetBottom, 10) + ITE_NAV_LIFT;

    // Collapsed ITE uses compact circle padding; expanded ITE clears the full 64px pill + lift
    assert.equal(iteCollapsed.barHeight, ITE_NAV_CIRCLE_SIZE);
    assert.equal(iteExpanded.barHeight, ITE_NAV_PILL_HEIGHT);
    assert.equal(iteExpanded.totalClearance, bottomAnchor + ITE_NAV_PILL_HEIGHT);
    assert.equal(iteExpanded.contentPaddingBottom, iteExpanded.totalClearance + 20);
    assert.ok(iteCollapsed.contentPaddingBottom < iteExpanded.contentPaddingBottom);

    // ICS and IBE values are completely invariant to expanded state and keep exact original formulas
    for (const expanded of [false, true]) {
      const ics = computeFloatingTabBarMetrics('ics', insetBottom, 1, expanded);
      const ibe = computeFloatingTabBarMetrics('ibe', insetBottom, 1, expanded);

      assert.equal(ics.barHeight, 56);
      assert.equal(ics.totalClearance, 64 + 6 + Math.max(insetBottom, 10));
      assert.equal(ics.contentPaddingBottom, ics.totalClearance + 20);
      assert.equal(ics.fabBottom, ics.totalClearance + 12);

      assert.equal(ibe.barHeight, 56);
      assert.equal(ibe.totalClearance, 56 + insetBottom);
      assert.equal(ibe.contentPaddingBottom, ibe.totalClearance + 20);
      assert.equal(ibe.fabBottom, ibe.totalClearance + 12);
    }
  }
});

test('low-sitting IteOwlDock moves up to clamp above the expanded pill and never overlaps circle or pill', () => {
  for (const insetBottom of [0, 34]) {
    const screenHeight = 844;
    const bottomAnchor = Math.max(insetBottom, 10) + ITE_NAV_LIFT;
    const circleTopEdge = screenHeight - (bottomAnchor + ITE_NAV_CIRCLE_SIZE);
    const expandedPillTopEdge = screenHeight - (bottomAnchor + ITE_NAV_PILL_HEIGHT);

    const collapsedMetrics = computeFloatingTabBarMetrics('ite', insetBottom, 1, false);
    const expandedMetrics = computeFloatingTabBarMetrics('ite', insetBottom, 1, true);

    const collapsedBounds = computeOwlBounds({
      width: 390,
      height: screenHeight,
      insetTop: 47,
      insetLeft: 0,
      insetRight: 0,
      tabBarClearance: Math.max(collapsedMetrics.totalClearance, collapsedMetrics.fabBottom - ITE_NAV_OWL_GAP),
      size: ITE_OWL_SIZE,
    });

    const expandedBounds = computeOwlBounds({
      width: 390,
      height: screenHeight,
      insetTop: 47,
      insetLeft: 0,
      insetRight: 0,
      tabBarClearance: Math.max(expandedMetrics.totalClearance, expandedMetrics.fabBottom - ITE_NAV_OWL_GAP),
      size: ITE_OWL_SIZE,
    });

    // Owl sitting as low as possible when collapsed (ratio = 0.99)
    const lowSpot = { side: 'right' as const, ratio: 0.99 };
    const posCollapsed = spotToCoordinates(lowSpot, collapsedBounds);
    const posExpanded = spotToCoordinates(lowSpot, expandedBounds);

    // Must not overlap collapsed circle when collapsed
    assert.ok(posCollapsed.y + ITE_OWL_SIZE <= circleTopEdge - ITE_NAV_OWL_GAP);

    // When the pill expands, the low-sitting owl moves upward strictly above the 64px expanded pill
    assert.ok(posExpanded.y < posCollapsed.y, 'Expected owl to move upward when pill expands');
    assert.ok(posExpanded.y + ITE_OWL_SIZE <= expandedPillTopEdge - ITE_NAV_OWL_GAP);

    // Also verify raw clampOwlPosition stays above both states
    const clampedExpanded = clampOwlPosition(390, screenHeight, expandedBounds);
    assert.ok(clampedExpanded.y + ITE_OWL_SIZE <= expandedPillTopEdge - ITE_NAV_OWL_GAP);
  }
});

test('IteTabBar removes full-screen outside-tap backdrop and renders accessible collapse button', () => {
  const source = readFileSync(
    resolve(process.cwd(), 'apps/mobile/src/components/navigation/IteTabBar.tsx'),
    'utf8'
  );
  assert.equal(source.includes('ite-tab-bar-backdrop'), false);
  assert.equal(source.includes('OUTSIDE_TAP'), false);
  assert.ok(source.includes('ite-nav-collapse-button'));
  assert.ok(source.includes('accessibilityLabel="Close navigation"'));
  assert.ok(source.includes('accessibilityLabel="Open navigation"'));
});
