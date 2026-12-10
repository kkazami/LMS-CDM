export const ITE_NAV_CIRCLE_SIZE = 56;
export const ITE_NAV_PILL_HEIGHT = 64;
export const ITE_NAV_LIFT = 6;
export const ITE_NAV_OWL_GAP = 12;

export type IteNavAction =
  | 'toggle'
  | 'tabSelected'
  | 'outsideTap'
  | 'moreSheetOpened'
  | 'androidBack';

export interface IteNavTransition {
  expanded: boolean;
  consumed: boolean;
}

/**
 * Pure state machine for the collapsible ITE bottom navigation circle/pill.
 * Once expanded, the pill stays open until explicitly toggled closed or dismissed
 * via Android hardware back press.
 */
export function reduceIteNavExpanded(
  expanded: boolean,
  action: IteNavAction
): IteNavTransition {
  switch (action) {
    case 'toggle':
      return { expanded: !expanded, consumed: true };
    case 'tabSelected':
    case 'outsideTap':
    case 'moreSheetOpened':
      return { expanded, consumed: false };
    case 'androidBack':
      return expanded
        ? { expanded: false, consumed: true }
        : { expanded: false, consumed: false };
  }
}

export interface TabBarClearanceMetrics {
  barHeight: number;
  bottomLift: number;
  totalClearance: number;
  contentPaddingBottom: number;
  fabBottom: number;
}

/**
 * Pure clearance calculator mirroring `useFloatingTabBarHeight`.
 * - `ics` and `ibe` keep their exact existing metrics regardless of `expanded`.
 * - `ite` switches bottom clearance between the compact 56px circle when collapsed
 *   and the full 64px pill + lift when expanded, so the last item on every ITE screen
 *   remains reachable while the pill stays open, and `IteOwlDock` clamps cleanly above
 *   whichever state is active.
 */
export function computeFloatingTabBarMetrics(
  code: string,
  insetBottom: number,
  fontScale: number,
  expanded = false
): TabBarClearanceMetrics {
  const safeBottom = Math.max(0, insetBottom);

  if (code === 'ite') {
    const bottomAnchor = Math.max(safeBottom, 10) + ITE_NAV_LIFT;
    if (expanded) {
      const totalClearance = bottomAnchor + ITE_NAV_PILL_HEIGHT;
      return {
        barHeight: ITE_NAV_PILL_HEIGHT,
        bottomLift: ITE_NAV_LIFT,
        totalClearance,
        contentPaddingBottom: totalClearance + 20,
        fabBottom: totalClearance + ITE_NAV_OWL_GAP,
      };
    }

    const totalClearance = bottomAnchor + 22;
    const circleTop = bottomAnchor + ITE_NAV_CIRCLE_SIZE;
    return {
      barHeight: ITE_NAV_CIRCLE_SIZE,
      bottomLift: ITE_NAV_LIFT,
      totalClearance,
      contentPaddingBottom: totalClearance + 12,
      fabBottom: circleTop + ITE_NAV_OWL_GAP,
    };
  }

  const isAnchored = code === 'ics' || code === 'ibe';
  const barHeight = isAnchored
    ? Math.max(56, Math.ceil(32 + 24 * Math.min(fontScale, 2)))
    : Math.max(76, Math.ceil(40 + 36 * Math.min(fontScale, 2)));
  const bottomLift = isAnchored ? 0 : Math.max(safeBottom, 12) + 6;
  const icsFloat =
    code === 'ics'
      ? 64 - barHeight + 6 + Math.max(safeBottom, 10) - safeBottom
      : 0;
  const totalClearance = barHeight + bottomLift + (isAnchored ? safeBottom : 0) + icsFloat;
  const contentPaddingBottom = totalClearance + 20;
  const fabBottom = totalClearance + 12;

  return {
    barHeight,
    bottomLift,
    totalClearance,
    contentPaddingBottom,
    fabBottom,
  };
}
