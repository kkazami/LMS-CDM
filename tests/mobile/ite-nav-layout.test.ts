import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ITE_NAV_CIRCLE_SIZE,
  ITE_NAV_LIFT,
  ITE_NAV_PILL_HEIGHT,
  computeFloatingTabBarMetrics,
  reduceIteNavExpanded,
} from '../../apps/mobile/src/lib/ite-nav-layout';
import {
  ITE_OWL_SIZE,
  clampOwlPosition,
  computeOwlBounds,
} from '../../apps/mobile/src/lib/ite-owl-geometry';

test('reduceIteNavExpanded handles toggle, tab selection, outside tap, More sheet, and Android back press', () => {
  // Collapsed -> toggle expands
  assert.deepEqual(reduceIteNavExpanded(false, 'TOGGLE'), { expanded: true, consumed: true });
  // Expanded -> toggle collapses
  assert.deepEqual(reduceIteNavExpanded(true, 'TOGGLE'), { expanded: false, consumed: true });
  // Selecting a tab collapses
  assert.deepEqual(reduceIteNavExpanded(true, 'SELECT_TAB'), { expanded: false, consumed: true });
  // Tapping outside collapses
  assert.deepEqual(reduceIteNavExpanded(true, 'OUTSIDE_TAP'), { expanded: false, consumed: true });
  // Opening More menu collapses
  assert.deepEqual(reduceIteNavExpanded(true, 'MORE_OPEN'), { expanded: false, consumed: true });
  // Android back press consumes only when expanded
  assert.deepEqual(reduceIteNavExpanded(true, 'BACK_PRESS'), { expanded: false, consumed: true });
  assert.deepEqual(reduceIteNavExpanded(false, 'BACK_PRESS'), { expanded: false, consumed: false });
});

test('ITE clearance reduces content bottom padding while ICS and IBE stay unchanged', () => {
  for (const insetBottom of [0, 16, 34]) {
    const ite = computeFloatingTabBarMetrics('ite', insetBottom, 1);
    const ics = computeFloatingTabBarMetrics('ics', insetBottom, 1);
    const ibe = computeFloatingTabBarMetrics('ibe', insetBottom, 1);

    // ITE uses compact collapsed-circle padding (significantly less than ICS full-width pill)
    assert.equal(ite.barHeight, ITE_NAV_CIRCLE_SIZE);
    assert.ok(
      ite.contentPaddingBottom < ics.contentPaddingBottom,
      `Expected ITE contentPaddingBottom (${ite.contentPaddingBottom}) < ICS (${ics.contentPaddingBottom})`
    );
    assert.ok(
      ite.totalClearance < ics.totalClearance,
      `Expected ITE totalClearance (${ite.totalClearance}) < ICS (${ics.totalClearance})`
    );

    // ICS and IBE keep their exact original formulas
    assert.equal(ics.totalClearance, 64 + 6 + Math.max(insetBottom, 10));
    assert.equal(ics.contentPaddingBottom, ics.totalClearance + 20);
    assert.equal(ibe.totalClearance, 56 + insetBottom);
    assert.equal(ibe.contentPaddingBottom, ibe.totalClearance + 20);

    // ITE fabBottom stays strictly above both the 56px circle and 64px expanded pill
    const bottomAnchor = Math.max(insetBottom, 10) + ITE_NAV_LIFT;
    assert.ok(ite.fabBottom >= bottomAnchor + ITE_NAV_CIRCLE_SIZE + 12);
    assert.ok(ite.fabBottom >= bottomAnchor + ITE_NAV_PILL_HEIGHT + 12);
  }
});

test('IteOwlDock bounds stay strictly above both collapsed circle and expanded navigation pill', () => {
  for (const insetBottom of [0, 34]) {
    const screenHeight = 844;
    const ite = computeFloatingTabBarMetrics('ite', insetBottom, 1);
    const navClearance = Math.max(ite.totalClearance, ite.fabBottom - 12);

    const bounds = computeOwlBounds({
      width: 390,
      height: screenHeight,
      insetTop: 47,
      insetLeft: 0,
      insetRight: 0,
      tabBarClearance: navClearance,
      size: ITE_OWL_SIZE,
    });

    const bottomMost = clampOwlPosition(390, screenHeight, bounds);
    const owlBottomEdge = bottomMost.y + ITE_OWL_SIZE;
    const expandedPillTopEdge =
      screenHeight - (Math.max(insetBottom, 10) + ITE_NAV_LIFT + ITE_NAV_PILL_HEIGHT);
    const circleTopEdge =
      screenHeight - (Math.max(insetBottom, 10) + ITE_NAV_LIFT + ITE_NAV_CIRCLE_SIZE);

    assert.ok(
      owlBottomEdge <= expandedPillTopEdge - 12,
      `Owl bottom (${owlBottomEdge}) must sit >=12px above expanded pill top (${expandedPillTopEdge})`
    );
    assert.ok(
      owlBottomEdge <= circleTopEdge - 12,
      `Owl bottom (${owlBottomEdge}) must sit >=12px above circle top (${circleTopEdge})`
    );
  }
});
