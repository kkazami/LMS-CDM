export const ITE_NAV_CIRCLE_SIZE = 56;
export const ITE_NAV_PILL_HEIGHT = 64;
export const ITE_NAV_LIFT = 6;
export const ITE_NAV_OWL_GAP = 12;

export type IteNavAction =
  | 'TOGGLE'
  | 'EXPAND'
  | 'COLLAPSE'
  | 'SELECT_TAB'
  | 'OUTSIDE_TAP'
  | 'MORE_OPEN'
  | 'BACK_PRESS';

export interface IteNavTransition {
  expanded: boolean;
  consumed: boolean;
}

/**
 * Pure state machine for the collapsible ITE bottom navigation circle/pill.
 */
export function reduceIteNavExpanded(
  expanded: boolean,
  action: IteNavAction
): IteNavTransition {
  switch (action) {
    case 'TOGGLE':
      return { expanded: !expanded, consumed: true };
    case 'EXPAND':
      return { expanded: true, consumed: !expanded };
    case 'COLLAPSE':
    case 'SELECT_TAB':
    case 'OUTSIDE_TAP':
    case 'MORE_OPEN':
      return { expanded: false, consumed: expanded };
    case 'BACK_PRESS':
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
 * - `ics` and `ibe` keep their exact existing metrics.
 * - `ite` uses compact collapsed-circle bottom padding for screen content while
 *   keeping `fabBottom` strictly above both the 56px circle and the 64px expanded pill
 *   so floating overlays (like IteOwlDock) never overlap either state.
 */
export function computeFloatingTabBarMetrics(
  code: string,
  insetBottom: number,
  fontScale: number
): TabBarClearanceMetrics {
  const safeBottom = Math.max(0, insetBottom);

  if (code === 'ite') {
    const bottomAnchor = Math.max(safeBottom, 10) + ITE_NAV_LIFT;
    const totalClearance = bottomAnchor + 22;
    const contentPaddingBottom = totalClearance + 12;
    const expandedTop = bottomAnchor + ITE_NAV_PILL_HEIGHT;
    return {
      barHeight: ITE_NAV_CIRCLE_SIZE,
      bottomLift: ITE_NAV_LIFT,
      totalClearance,
      contentPaddingBottom,
      fabBottom: expandedTop + ITE_NAV_OWL_GAP,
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
