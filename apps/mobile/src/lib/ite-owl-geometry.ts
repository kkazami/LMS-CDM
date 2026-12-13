import { isIteUser } from './ite-eligibility';

export const ITE_OWL_SIZE = 64;
export const ITE_OWL_EDGE_MARGIN = 10;
export const ITE_OWL_HEADER_CLEARANCE = 64;
export const ITE_OWL_TAB_GAP = 12;
export const ITE_OWL_SLEEP_AFTER_MS = 45_000;

export type IteOwlEdge = 'left' | 'right';

export interface IteOwlSpot {
  side: IteOwlEdge;
  /** Vertical center ratio (0..1) relative to screen height. */
  ratio: number;
}

export const DEFAULT_ITE_OWL_SPOT: Readonly<IteOwlSpot> = {
  side: 'right',
  ratio: 0.76,
};

export interface IteOwlBoundsInput {
  width: number;
  height: number;
  insetTop: number;
  insetLeft: number;
  insetRight: number;
  tabBarClearance: number;
  size?: number;
}

export interface IteOwlBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  size: number;
}

export interface IteOwlUserLike {
  id?: string | null;
  role?: string | null;
  institute?: { code?: string | null } | null;
}

const ALLOWED_ITE_OWL_ROLES = new Set(['STUDENT', 'TEACHER', 'PROFESSOR']);

/**
 * Gating rule for the ITE Lazy Owl assistant:
 * - Institute must be `ite` (case-insensitive)
 * - Role must be STUDENT, TEACHER, or PROFESSOR
 * - Hidden for ADMIN, unknown roles, ICS, IBE, and logged-out users
 */
export function isIteOwlUser(user?: IteOwlUserLike | null): boolean {
  if (!user) return false;
  if (!isIteUser({ institute: { code: user.institute?.code ?? undefined } })) {
    return false;
  }
  const role = (user.role ?? '').trim().toUpperCase();
  return ALLOWED_ITE_OWL_ROLES.has(role);
}

export function iteOwlOwnerKey(user?: IteOwlUserLike | null): string | null {
  if (!isIteOwlUser(user)) return null;
  const userId = (user?.id ?? '').trim();
  if (!userId) return null;
  const code = (user?.institute?.code ?? '').trim().toLowerCase();
  return `${code}:${userId}`;
}

export function iteOwlSpotStorageKey(instituteCode: string, userId: string): string {
  return `ite_owl_spot_${instituteCode.trim().toLowerCase()}_${userId.trim()}`;
}

export function iteOwlHiddenStorageKey(instituteCode: string, userId: string): string {
  return `ite_owl_hidden_${instituteCode.trim().toLowerCase()}_${userId.trim()}`;
}

export function computeOwlBounds(input: IteOwlBoundsInput): IteOwlBounds {
  const size = input.size ?? ITE_OWL_SIZE;
  const width = Math.max(size, input.width);
  const height = Math.max(size, input.height);

  const minX = Math.max(ITE_OWL_EDGE_MARGIN, input.insetLeft + 4);
  const maxX = Math.max(minX, width - size - Math.max(ITE_OWL_EDGE_MARGIN, input.insetRight + 4));

  const minY = Math.max(0, input.insetTop + ITE_OWL_HEADER_CLEARANCE);
  const maxY = Math.max(minY, height - input.tabBarClearance - size - ITE_OWL_TAB_GAP);

  return { minX, maxX, minY, maxY, width, height, size };
}

export function clampOwlPosition(
  x: number,
  y: number,
  bounds: IteOwlBounds
): { x: number; y: number } {
  const clampedX = Math.max(bounds.minX, Math.min(bounds.maxX, x));
  const clampedY = Math.max(bounds.minY, Math.min(bounds.maxY, y));
  return { x: clampedX, y: clampedY };
}

export function spotToCoordinates(
  spot: IteOwlSpot,
  bounds: IteOwlBounds
): { x: number; y: number } {
  const rawY = spot.ratio * bounds.height - bounds.size / 2;
  const clampedY = Math.max(bounds.minY, Math.min(bounds.maxY, rawY));
  const x = spot.side === 'left' ? bounds.minX : bounds.maxX;
  return { x, y: clampedY };
}

export function snapOwlToEdge(
  x: number,
  y: number,
  bounds: IteOwlBounds
): IteOwlSpot & { x: number; y: number } {
  const centerX = x + bounds.size / 2;
  const side: IteOwlEdge = centerX < bounds.width / 2 ? 'left' : 'right';
  const clampedY = Math.max(bounds.minY, Math.min(bounds.maxY, y));
  const snappedX = side === 'left' ? bounds.minX : bounds.maxX;
  const rawRatio = (clampedY + bounds.size / 2) / Math.max(1, bounds.height);
  const ratio = Math.max(0, Math.min(1, rawRatio));
  return { side, ratio, x: snappedX, y: clampedY };
}

export function serializeOwlSpot(spot: IteOwlSpot): string {
  const ratio = Math.max(0, Math.min(1, Number.isFinite(spot.ratio) ? spot.ratio : DEFAULT_ITE_OWL_SPOT.ratio));
  return `${spot.side}:${ratio.toFixed(4)}`;
}

export function parseOwlSpot(raw: string | null | undefined): IteOwlSpot {
  if (!raw) return DEFAULT_ITE_OWL_SPOT;
  const [side, ratioStr] = raw.split(':');
  const ratio = Number(ratioStr);
  if ((side === 'left' || side === 'right') && Number.isFinite(ratio)) {
    return { side, ratio: Math.max(0, Math.min(1, ratio)) };
  }
  return DEFAULT_ITE_OWL_SPOT;
}

/**
 * Pure session-owner transition helper for in-memory chat messages.
 * Clears messages immediately on logout (`nextOwnerKey === null`) or account switch.
 */
export function reconcileOwlChatOwner<T>(
  previousOwnerKey: string | null,
  nextOwnerKey: string | null,
  messages: readonly T[]
): { ownerKey: string | null; messages: T[]; cleared: boolean } {
  if (!nextOwnerKey || previousOwnerKey !== nextOwnerKey) {
    return {
      ownerKey: nextOwnerKey,
      messages: [],
      cleared: messages.length > 0 || previousOwnerKey !== nextOwnerKey,
    };
  }
  return {
    ownerKey: nextOwnerKey,
    messages: [...messages],
    cleared: false,
  };
}
