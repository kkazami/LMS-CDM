import type { ChatbotSnapSide, ResolvedBubblePosition } from "./ite-chatbot-drag";

export const ITE_CHAT_SUGGESTIONS = [
  "What deadlines do I have this week?",
  "How are my grades looking right now?",
  "Help me plan a study schedule for my classes",
  "What should I focus on most in my courses?",
] as const;

export const ITE_FACULTY_CHAT_SUGGESTIONS = [
  "Which submissions need grading?",
  "Which students need attention right now?",
  "Summarize my assigned courses and pending work",
  "Draft a class announcement for upcoming deadlines",
] as const;

export const DESKTOP_PANEL_WIDTH_PX = 400;
export const DESKTOP_PANEL_MAX_HEIGHT_PX = 640;
export const PANEL_HEADER_CLEARANCE_PX = 68;
export const PANEL_EDGE_MARGIN_PX = 16;
export const PANEL_BUBBLE_GAP_PX = 12;

export const DEFAULT_RATE_LIMIT_RETRY_SECONDS = 30;
export const MAX_RATE_LIMIT_RETRY_SECONDS = 60;

export type IteChatErrorKind = "rate_limit" | "offline" | "server";

export interface IteChatErrorState {
  kind: IteChatErrorKind;
  message: string;
  retryPrompt: string;
  retryAvailableAt: number | null;
}

export interface IteChatHistoryItem {
  id: string;
  role: "user" | "bot";
  text: string;
}

export interface ChatPanelAnchorStyle {
  side: ChatbotSnapSide;
  left: number;
  top: number;
  width: number;
  maxHeight: number;
  transformOrigin: string;
}

/**
 * Extracts a friendly first name from the student's real session name.
 */
export function getStudentFirstName(userName: string | null | undefined): string | null {
  const cleaned = (userName ?? "").trim();
  if (!cleaned) return null;
  const first = cleaned.split(/\s+/)[0];
  return first || null;
}

const KNOWN_TITLE_PATTERN = /^(?:prof\.?|professor|dr\.?|mr\.?|ms\.?|mrs\.?|engr\.?)$/i;

/**
 * Extracts a faculty greeting name from the real session name without inventing a title.
 * If the session name already starts with a title (e.g. "Prof. Maria Santos"), preserves
 * the title + first name ("Prof. Maria"); otherwise returns the first name as-is.
 */
export function getFacultyGreetingName(userName: string | null | undefined): string | null {
  const cleaned = (userName ?? "").trim();
  if (!cleaned) return null;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  if (KNOWN_TITLE_PATTERN.test(parts[0]) && parts.length >= 2) {
    return `${parts[0]} ${parts[1]}`;
  }
  return parts[0];
}

/**
 * Computes desktop panel position anchored above the owl bubble on its snapped side (left/right),
 * clamped cleanly inside the viewport and below the Topbar header.
 */
export function computeChatPanelAnchor(
  bubblePos: ResolvedBubblePosition | null,
  viewportWidth: number,
  viewportHeight: number,
  bubbleSize: number = 64
): ChatPanelAnchorStyle {
  const width = Math.min(DESKTOP_PANEL_WIDTH_PX, Math.max(280, viewportWidth - PANEL_EDGE_MARGIN_PX * 2));
  const maxHeight = Math.min(
    Math.round(viewportHeight * 0.78),
    DESKTOP_PANEL_MAX_HEIGHT_PX,
    Math.max(300, viewportHeight - PANEL_HEADER_CLEARANCE_PX - PANEL_EDGE_MARGIN_PX * 2)
  );

  const side: ChatbotSnapSide = bubblePos?.side ?? "right";
  const desiredLeft =
    side === "left"
      ? (bubblePos?.x ?? PANEL_EDGE_MARGIN_PX)
      : (bubblePos ? bubblePos.x + bubbleSize - width : viewportWidth - 24 - width);

  const minLeft = PANEL_EDGE_MARGIN_PX;
  const maxLeft = Math.max(minLeft, viewportWidth - PANEL_EDGE_MARGIN_PX - width);
  const left = Math.round(Math.min(maxLeft, Math.max(minLeft, desiredLeft)));

  // Prefer opening above the owl bubble; clamp inside [PANEL_HEADER_CLEARANCE_PX, viewportHeight - maxHeight - margin]
  const bubbleTop = bubblePos ? bubblePos.y : viewportHeight - 24 - bubbleSize;
  const desiredTop = bubbleTop - PANEL_BUBBLE_GAP_PX - maxHeight;
  const minTop = PANEL_HEADER_CLEARANCE_PX;
  const maxTop = Math.max(minTop, viewportHeight - PANEL_EDGE_MARGIN_PX - maxHeight);
  const top = Math.round(Math.min(maxTop, Math.max(minTop, desiredTop)));

  const transformOrigin = side === "left" ? "bottom left" : "bottom right";

  return { side, left, top, width, maxHeight, transformOrigin };
}

/**
 * Pure send planner:
 * - Blocks double sends while an API call is already in flight.
 * - Normal send appends a user bubble and uses prior history.
 * - Retry does NOT append a duplicate user bubble, clears the error banner,
 *   and excludes the trailing identical user message from history so the API receives it once.
 */
export function planIteChatSend(params: {
  rawText: string;
  isInFlight: boolean;
  isRetry: boolean;
  messages: readonly IteChatHistoryItem[];
}): {
  allowed: boolean;
  text: string;
  shouldAppendUserMessage: boolean;
  shouldClearError: boolean;
  apiHistory: Array<{ role: "user" | "bot"; text: string }>;
} {
  const text = params.rawText.trim();
  if (!text || params.isInFlight) {
    return {
      allowed: false,
      text: "",
      shouldAppendUserMessage: false,
      shouldClearError: false,
      apiHistory: [],
    };
  }

  const nonWelcome = params.messages.filter((m) => m.id !== "welcome");
  let historySource = nonWelcome;
  if (params.isRetry && nonWelcome.length > 0) {
    const last = nonWelcome[nonWelcome.length - 1];
    if (last.role === "user" && last.text.trim() === text) {
      historySource = nonWelcome.slice(0, -1);
    }
  }

  return {
    allowed: true,
    text,
    shouldAppendUserMessage: !params.isRetry,
    shouldClearError: true,
    apiHistory: historySource.map((m) => ({ role: m.role, text: m.text })),
  };
}

/**
 * Parses a Retry-After header (seconds) into a safe countdown bounded to [5, 60] seconds.
 */
export function parseRateLimitRetrySeconds(retryAfterHeader: string | null | undefined): number {
  if (!retryAfterHeader) return DEFAULT_RATE_LIMIT_RETRY_SECONDS;
  const parsed = Number.parseInt(retryAfterHeader.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_RATE_LIMIT_RETRY_SECONDS;
  }
  return Math.min(MAX_RATE_LIMIT_RETRY_SECONDS, Math.max(5, parsed));
}

/**
 * Classifies an ITE chat failure into a banner-only error state (never duplicates as an owl bubble).
 */
export function buildIteChatError(params: {
  status?: number;
  serverMessage?: string | null;
  retryPrompt: string;
  isOffline?: boolean;
  retryAfterHeader?: string | null;
  nowMs?: number;
}): IteChatErrorState {
  const now = params.nowMs ?? Date.now();

  if (params.status === 429) {
    const seconds = parseRateLimitRetrySeconds(params.retryAfterHeader);
    return {
      kind: "rate_limit",
      message:
        params.serverMessage?.trim() ||
        "You're sending messages a bit too fast. Please wait a moment before trying again.",
      retryPrompt: params.retryPrompt,
      retryAvailableAt: now + seconds * 1000,
    };
  }

  if (params.isOffline) {
    return {
      kind: "offline",
      message: "You appear to be offline. Check your connection and try again.",
      retryPrompt: params.retryPrompt,
      retryAvailableAt: null,
    };
  }

  return {
    kind: "server",
    message:
      params.serverMessage?.trim() ||
      "Couldn't reach ITE Study Owl right now. Please try again.",
    retryPrompt: params.retryPrompt,
    retryAvailableAt: null,
  };
}

/**
 * Remaining whole seconds before a rate-limited Retry button re-enables.
 */
export function getRetryRemainingSeconds(
  retryAvailableAt: number | null | undefined,
  nowMs: number = Date.now()
): number {
  if (typeof retryAvailableAt !== "number" || !Number.isFinite(retryAvailableAt)) {
    return 0;
  }
  const diffMs = retryAvailableAt - nowMs;
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 1000);
}

// ── Safe Markdown & Link Tokenizer (pure, no dangerouslySetInnerHTML) ──

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "bold"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string };

export type MarkdownBlock =
  | { type: "paragraph"; tokens: InlineToken[] }
  | { type: "ul"; items: InlineToken[][] }
  | { type: "ol"; items: InlineToken[][] };

/**
 * Allows only http:// and https:// URLs; rejects javascript:, data:, vbscript:, etc.
 */
export function sanitizeChatUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function parseSafeInlineTokens(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern =
    /(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|(https?:\/\/[^\s<>()]+))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: "text", value: line.slice(lastIndex, match.index) });
    }

    if (match[2] !== undefined) {
      tokens.push({ type: "bold", value: match[2] });
    } else if (match[3] !== undefined) {
      tokens.push({ type: "code", value: match[3] });
    } else if (match[4] !== undefined && match[5] !== undefined) {
      const safe = sanitizeChatUrl(match[5]);
      if (safe) {
        tokens.push({ type: "link", label: match[4], href: safe });
      } else {
        tokens.push({ type: "text", value: match[4] });
      }
    } else if (match[6] !== undefined) {
      const raw = match[6].replace(/[.,!?;:]+$/, "");
      const trailing = match[6].slice(raw.length);
      const safe = sanitizeChatUrl(raw);
      if (safe) {
        tokens.push({ type: "link", label: raw, href: safe });
      } else {
        tokens.push({ type: "text", value: raw });
      }
      if (trailing) {
        tokens.push({ type: "text", value: trailing });
      }
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: "text", value: line.slice(lastIndex) });
  }

  return tokens.length > 0 ? tokens : [{ type: "text", value: line }];
}

export function parseSafeMarkdownBlocks(text: string): MarkdownBlock[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(parseSafeInlineTokens(lines[i].trim().replace(/^[-*•]\s+/, "")));
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(parseSafeInlineTokens(lines[i].trim().replace(/^\d+\.\s+/, "")));
        i++;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({
      type: "paragraph",
      tokens: parseSafeInlineTokens(paraLines.join("\n")),
    });
  }

  return blocks;
}
