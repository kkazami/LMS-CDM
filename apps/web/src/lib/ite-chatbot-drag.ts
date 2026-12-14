export type ChatbotSnapSide = "left" | "right";

export interface ChatbotDraggableConfig {
  storageKey: string;
  avoidRightTab?: boolean;
}

export interface StoredChatbotPosition {
  side: ChatbotSnapSide;
  yRatio: number;
}

export interface ViewportMetrics {
  width: number;
  height: number;
  bubbleSize: number;
  isDesktop: boolean;
}

export interface ResolvedBubblePosition {
  side: ChatbotSnapSide;
  x: number;
  y: number;
  yRatio: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DRAG_THRESHOLD_PX = 6;
export const HEADER_CLEARANCE_PX = 76;
export const DESKTOP_EDGE_MARGIN_PX = 24;
export const MOBILE_EDGE_MARGIN_PX = 16;
export const DESKTOP_BOTTOM_CLEARANCE_PX = 24;
export const MOBILE_BOTTOM_CLEARANCE_PX = 76;

/**
 * Draggable web chatbot bubble is strictly enabled for ITE students only.
 */
export function canEnableIteDraggableChatbot(
  instituteCode: string | null | undefined,
  userRole: string | null | undefined
): boolean {
  if (!instituteCode || !userRole) return false;
  return (
    instituteCode.trim().toLowerCase() === "ite" &&
    userRole.trim().toUpperCase() === "STUDENT"
  );
}

/**
 * Per-user, per-institute localStorage key for persisted chatbot bubble position.
 */
export function buildIteChatbotStorageKey(
  userId: string | null | undefined,
  instituteCode: string
): string {
  const inst = instituteCode.trim().toLowerCase() || "ite";
  const uid = userId?.trim() || "anon";
  return `ite-chatbot-pos:${inst}:${uid}`;
}

/**
 * Returns true once pointer movement meets or exceeds the drag threshold (default 6px).
 */
export function hasExceededDragThreshold(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  thresholdPx: number = DRAG_THRESHOLD_PX
): boolean {
  return Math.hypot(currentX - startX, currentY - startY) >= thresholdPx;
}

function getBounds(metrics: ViewportMetrics) {
  const edgeMargin = metrics.isDesktop ? DESKTOP_EDGE_MARGIN_PX : MOBILE_EDGE_MARGIN_PX;
  const bottomClearance = metrics.isDesktop
    ? DESKTOP_BOTTOM_CLEARANCE_PX
    : MOBILE_BOTTOM_CLEARANCE_PX;

  const minX = edgeMargin;
  const maxX = Math.max(minX, metrics.width - edgeMargin - metrics.bubbleSize);
  const minY = HEADER_CLEARANCE_PX;
  const maxY = Math.max(minY, metrics.height - bottomClearance - metrics.bubbleSize);

  return { edgeMargin, minX, maxX, minY, maxY };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampBubblePosition(
  x: number,
  y: number,
  metrics: ViewportMetrics
): { x: number; y: number } {
  const { minX, maxX, minY, maxY } = getBounds(metrics);
  return {
    x: clamp(x, minX, maxX),
    y: clamp(y, minY, maxY),
  };
}

/**
 * Right-edge Participation drawer tab sits around 54% viewport height (~68px tall).
 * When snapped to the right edge, nudge the chatbot bubble clear of that vertical band.
 */
export function avoidRightDrawerTabZone(y: number, metrics: ViewportMetrics): number {
  const { minY, maxY } = getBounds(metrics);
  const tabCenterY = metrics.height * 0.54;
  const tabHalfHeight = 46; // includes padding + badge clearance
  const tabTop = tabCenterY - tabHalfHeight;
  const tabBottom = tabCenterY + tabHalfHeight;

  const bubbleBottom = y + metrics.bubbleSize;
  const overlapsTab = y < tabBottom && bubbleBottom > tabTop;
  if (!overlapsTab) {
    return clamp(y, minY, maxY);
  }

  const candidateAbove = tabTop - metrics.bubbleSize - 8;
  const candidateBelow = tabBottom + 8;

  const canPlaceAbove = candidateAbove >= minY;
  const canPlaceBelow = candidateBelow <= maxY;

  if (canPlaceAbove && canPlaceBelow) {
    const distAbove = Math.abs(y - candidateAbove);
    const distBelow = Math.abs(candidateBelow - y);
    return distAbove <= distBelow ? candidateAbove : candidateBelow;
  }
  if (canPlaceBelow) return candidateBelow;
  if (canPlaceAbove) return candidateAbove;
  return clamp(y, minY, maxY);
}

export function snapBubbleToEdge(
  x: number,
  y: number,
  metrics: ViewportMetrics,
  avoidRightTab: boolean = true
): ResolvedBubblePosition {
  const { minX, maxX, minY, maxY } = getBounds(metrics);
  const centerX = x + metrics.bubbleSize / 2;
  const side: ChatbotSnapSide = centerX < metrics.width / 2 ? "left" : "right";
  const snappedX = side === "left" ? minX : maxX;

  let finalY = clamp(y, minY, maxY);
  if (side === "right" && avoidRightTab) {
    finalY = avoidRightDrawerTabZone(finalY, metrics);
  }

  const spanY = Math.max(1, maxY - minY);
  const yRatio = clamp((finalY - minY) / spanY, 0, 1);

  return { side, x: snappedX, y: finalY, yRatio };
}

export function resolveStoredPosition(
  stored: StoredChatbotPosition | null,
  metrics: ViewportMetrics,
  avoidRightTab: boolean = true
): ResolvedBubblePosition {
  const { minX, maxX, minY, maxY } = getBounds(metrics);
  const side: ChatbotSnapSide = stored ? stored.side : "right";
  const ratio = stored ? clamp(stored.yRatio, 0, 1) : 1;

  let y = minY + ratio * Math.max(0, maxY - minY);
  if (side === "right" && avoidRightTab) {
    y = avoidRightDrawerTabZone(y, metrics);
  } else {
    y = clamp(y, minY, maxY);
  }

  const x = side === "left" ? minX : maxX;
  const spanY = Math.max(1, maxY - minY);
  const yRatio = clamp((y - minY) / spanY, 0, 1);

  return { side, x, y, yRatio };
}

export function readStoredChatbotPosition(
  storageKey: string,
  storage?: StorageLike | null
): StoredChatbotPosition | null {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    if (!target) return null;

    const raw = target.getItem(storageKey);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredChatbotPosition>;
    if (
      (parsed.side !== "left" && parsed.side !== "right") ||
      typeof parsed.yRatio !== "number" ||
      !Number.isFinite(parsed.yRatio)
    ) {
      return null;
    }

    return {
      side: parsed.side,
      yRatio: clamp(parsed.yRatio, 0, 1),
    };
  } catch {
    return null;
  }
}

export function writeStoredChatbotPosition(
  storageKey: string,
  position: StoredChatbotPosition,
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
      storageKey,
      JSON.stringify({
        side: position.side,
        yRatio: clamp(position.yRatio, 0, 1),
      })
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

// ── ITE Lazy Owl pure state & timing helpers (shared by web IteLazyOwl & unit tests) ──

export type IteOwlMood = "idle" | "sleep" | "drag" | "thinking" | "happy";
export type IteOwlTransientCue = "none" | "blink" | "yawn";
export type IteOwlEyeState =
  | "lazy"
  | "blink"
  | "sleep"
  | "yawn"
  | "wide"
  | "thinking"
  | "happy";

export const OWL_BLINK_MIN_MS = 4000;
export const OWL_BLINK_MAX_MS = 8000;
export const OWL_BLINK_DURATION_MS = 250;
export const OWL_YAWN_MIN_MS = 22000;
export const OWL_YAWN_MAX_MS = 35000;
export const OWL_YAWN_DURATION_MS = 1200;
export const OWL_SLEEP_IDLE_MS = 45000;

/**
 * Random slow-blink interval in [4000, 8000] ms.
 */
export function getNextBlinkDelayMs(random: () => number = Math.random): number {
  const r = clamp(random(), 0, 1);
  return Math.round(OWL_BLINK_MIN_MS + r * (OWL_BLINK_MAX_MS - OWL_BLINK_MIN_MS));
}

/**
 * Random idle yawn interval in [22000, 35000] ms.
 */
export function getNextYawnDelayMs(random: () => number = Math.random): number {
  const r = clamp(random(), 0, 1);
  return Math.round(OWL_YAWN_MIN_MS + r * (OWL_YAWN_MAX_MS - OWL_YAWN_MIN_MS));
}

/**
 * Returns true once inactivity duration reaches or exceeds 45 seconds.
 */
export function shouldOwlSleep(
  lastInteractionMs: number,
  nowMs: number,
  sleepAfterMs: number = OWL_SLEEP_IDLE_MS
): boolean {
  return nowMs - lastInteractionMs >= sleepAfterMs;
}

/**
 * Resolves the active owl mood from interaction flags and inactivity state.
 */
export function resolveOwlMood(params: {
  isDragging: boolean;
  isThinking?: boolean;
  isHappy?: boolean;
  isSleeping: boolean;
}): IteOwlMood {
  if (params.isDragging) return "drag";
  if (params.isThinking) return "thinking";
  if (params.isHappy) return "happy";
  if (params.isSleeping) return "sleep";
  return "idle";
}

/**
 * Resolves which eye artwork to render for a given mood and transient cue.
 */
export function resolveOwlEyeState(
  mood: IteOwlMood,
  cue: IteOwlTransientCue
): IteOwlEyeState {
  if (mood === "sleep") return "sleep";
  if (mood === "drag") return "wide";
  if (mood === "happy") return "happy";
  if (mood === "thinking") return "thinking";
  if (cue === "yawn") return "yawn";
  if (cue === "blink") return "blink";
  return "lazy";
}

