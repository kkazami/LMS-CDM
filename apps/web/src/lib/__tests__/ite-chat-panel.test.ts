import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { canEnableIteDraggableChatbot } from "../ite-chatbot-drag";
import {
  buildIteChatError,
  computeChatPanelAnchor,
  DEFAULT_RATE_LIMIT_RETRY_SECONDS,
  DESKTOP_PANEL_MAX_HEIGHT_PX,
  DESKTOP_PANEL_WIDTH_PX,
  getRetryRemainingSeconds,
  getStudentFirstName,
  ITE_CHAT_SUGGESTIONS,
  MAX_RATE_LIMIT_RETRY_SECONDS,
  PANEL_EDGE_MARGIN_PX,
  PANEL_HEADER_CLEARANCE_PX,
  parseRateLimitRetrySeconds,
  parseSafeInlineTokens,
  parseSafeMarkdownBlocks,
  planIteChatSend,
  sanitizeChatUrl,
} from "../ite-chat-panel";

function readWebFile(relFromRepo: string): string {
  const fromRoot = path.resolve(process.cwd(), relFromRepo);
  const resolved = fromRoot.includes(
    `${path.sep}apps${path.sep}web${path.sep}apps${path.sep}web`
  )
    ? path.resolve(process.cwd(), relFromRepo.replace(/^apps\/web\//, ""))
    : fromRoot;
  return readFileSync(resolved, "utf8");
}

describe("ITE Chat Panel gating & isolation", () => {
  it("enables new panel only for ITE students; ICS, IBE, and ITE teachers get the original panel", () => {
    assert.equal(canEnableIteDraggableChatbot("ite", "STUDENT"), true);
    assert.equal(canEnableIteDraggableChatbot("ics", "STUDENT"), false);
    assert.equal(canEnableIteDraggableChatbot("ibe", "STUDENT"), false);
    assert.equal(canEnableIteDraggableChatbot("ite", "TEACHER"), false);
    assert.equal(canEnableIteDraggableChatbot("ite", "PROFESSOR"), false);
    assert.equal(canEnableIteDraggableChatbot("ite", "ADMIN"), false);
  });

  it("renders IteChatPanel exclusively inside isOpen && draggableConfig and keeps default panel unchanged", () => {
    const source = readWebFile("apps/web/src/components/common/ChatbotWidget.tsx");
    const itePanelStart = source.indexOf("{isOpen && draggableConfig && (");
    const defaultPanelStart = source.indexOf("{isOpen && !draggableConfig && (");

    assert.ok(itePanelStart !== -1, "Expected ITE-only panel branch");
    assert.ok(defaultPanelStart > itePanelStart, "Expected dedicated default panel branch");

    const iteBranch = source.slice(itePanelStart, defaultPanelStart);
    const defaultBranch = source.slice(defaultPanelStart);

    assert.ok(iteBranch.includes("<IteChatPanel"), "ITE branch must render IteChatPanel");
    assert.equal(
      defaultBranch.includes("IteChatPanel"),
      false,
      "Default branch for ICS/IBE/ITE teachers must never reference IteChatPanel"
    );
    assert.ok(
      defaultBranch.includes('aria-label="CdM Assistant chat"'),
      "Default panel aria-label must remain unchanged"
    );
  });
});

describe("ITE Chat Panel suggestions & student greeting helper", () => {
  it("provides 4 non-empty ITE student suggestion chips with no ICS wording", () => {
    assert.equal(ITE_CHAT_SUGGESTIONS.length, 4);
    for (const chip of ITE_CHAT_SUGGESTIONS) {
      assert.ok(chip.trim().length > 10);
      assert.equal(/codelab|pompom|ohmward|ics/i.test(chip), false);
    }
  });

  it("extracts the student's real first name safely", () => {
    assert.equal(getStudentFirstName("Maria Clara Santos"), "Maria");
    assert.equal(getStudentFirstName("  Juan  "), "Juan");
    assert.equal(getStudentFirstName(""), null);
    assert.equal(getStudentFirstName(null), null);
    assert.equal(getStudentFirstName(undefined), null);
  });
});

describe("ITE Chat Panel anchor & viewport clamp math", () => {
  it("anchors above the owl bubble on the right side and clamps inside the viewport", () => {
    const anchor = computeChatPanelAnchor(
      { side: "right", x: 1192, y: 712, yRatio: 1 },
      1280,
      800,
      64
    );
    assert.equal(anchor.side, "right");
    assert.equal(anchor.width, DESKTOP_PANEL_WIDTH_PX);
    assert.equal(anchor.transformOrigin, "bottom right");
    assert.ok(anchor.left + anchor.width <= 1280 - PANEL_EDGE_MARGIN_PX);
    assert.ok(anchor.top >= PANEL_HEADER_CLEARANCE_PX);
    assert.ok(anchor.maxHeight <= DESKTOP_PANEL_MAX_HEIGHT_PX);
  });

  it("anchors on the left side when the owl bubble is snapped left", () => {
    const anchor = computeChatPanelAnchor(
      { side: "left", x: 24, y: 650, yRatio: 0.9 },
      1280,
      800,
      64
    );
    assert.equal(anchor.side, "left");
    assert.equal(anchor.left, 24);
    assert.equal(anchor.transformOrigin, "bottom left");
    assert.ok(anchor.top >= PANEL_HEADER_CLEARANCE_PX);
  });

  it("clamps below the header even when the bubble is near the top", () => {
    const anchor = computeChatPanelAnchor(
      { side: "right", x: 1192, y: 120, yRatio: 0.05 },
      1280,
      720,
      64
    );
    assert.ok(anchor.top >= PANEL_HEADER_CLEARANCE_PX);
    assert.ok(anchor.top + anchor.maxHeight <= 720 - PANEL_EDGE_MARGIN_PX);
  });
});

describe("ITE Chat send planner: retry deduplication & double-send blocking (items 1 & 3)", () => {
  it("appends user message on normal send and clears any prior error", () => {
    const plan = planIteChatSend({
      rawText: "  What is due this week?  ",
      isInFlight: false,
      isRetry: false,
      messages: [
        { id: "welcome", role: "bot", text: "Hi!" },
        { id: "m1", role: "user", text: "Hello" },
        { id: "m2", role: "bot", text: "Hi there!" },
      ],
    });
    assert.equal(plan.allowed, true);
    assert.equal(plan.text, "What is due this week?");
    assert.equal(plan.shouldAppendUserMessage, true);
    assert.equal(plan.shouldClearError, true);
    assert.deepEqual(plan.apiHistory, [
      { role: "user", text: "Hello" },
      { role: "bot", text: "Hi there!" },
    ]);
  });

  it("retry does NOT duplicate the student's message and strips the trailing duplicate from API history", () => {
    const plan = planIteChatSend({
      rawText: "What is due this week?",
      isInFlight: false,
      isRetry: true,
      messages: [
        { id: "welcome", role: "bot", text: "Hi!" },
        { id: "m1", role: "user", text: "Hello" },
        { id: "m2", role: "bot", text: "Hi there!" },
        { id: "m3", role: "user", text: "What is due this week?" },
      ],
    });
    assert.equal(plan.allowed, true);
    assert.equal(plan.shouldAppendUserMessage, false);
    assert.equal(plan.shouldClearError, true);
    assert.deepEqual(plan.apiHistory, [
      { role: "user", text: "Hello" },
      { role: "bot", text: "Hi there!" },
    ]);
  });

  it("blocks double sends while a request is already in flight and rejects blank prompts", () => {
    const blocked = planIteChatSend({
      rawText: "Hello",
      isInFlight: true,
      isRetry: false,
      messages: [],
    });
    assert.equal(blocked.allowed, false);

    const blank = planIteChatSend({
      rawText: "   \n  ",
      isInFlight: false,
      isRetry: false,
      messages: [],
    });
    assert.equal(blank.allowed, false);
  });

  it("keeps sending, typing, and error state in ChatbotWidget rather than IteChatPanel", () => {
    const widgetSource = readWebFile("apps/web/src/components/common/ChatbotWidget.tsx");
    const panelSource = readWebFile("apps/web/src/components/institute/ite/IteChatPanel.tsx");

    assert.ok(widgetSource.includes("iteSendingRef"), "ChatbotWidget must hold in-flight ref");
    assert.ok(widgetSource.includes("const [iteError"), "ChatbotWidget must hold error state");
    assert.equal(
      panelSource.includes("/api/chatbot/message"),
      false,
      "IteChatPanel must not own the fetch so closing mid-reply never loses state"
    );
  });
});

describe("Rate limit (429), offline, and server error handling (item 2)", () => {
  it("builds a banner-only 429 error with countdown bounded to <= 60s", () => {
    const now = 1_700_000_000_000;
    const err = buildIteChatError({
      status: 429,
      serverMessage: "Too fast — wait a moment.",
      retryPrompt: "Help me study",
      retryAfterHeader: "120",
      nowMs: now,
    });
    assert.equal(err.kind, "rate_limit");
    assert.equal(err.message, "Too fast — wait a moment.");
    assert.equal(err.retryPrompt, "Help me study");
    assert.equal(err.retryAvailableAt, now + MAX_RATE_LIMIT_RETRY_SECONDS * 1000);
    assert.equal(getRetryRemainingSeconds(err.retryAvailableAt, now), 60);
    assert.equal(getRetryRemainingSeconds(err.retryAvailableAt, now + 60_000), 0);

    // Default countdown when Retry-After is absent or invalid
    assert.equal(parseRateLimitRetrySeconds(null), DEFAULT_RATE_LIMIT_RETRY_SECONDS);
    assert.equal(parseRateLimitRetrySeconds("abc"), DEFAULT_RATE_LIMIT_RETRY_SECONDS);
    assert.equal(parseRateLimitRetrySeconds("2"), 5);
    assert.equal(parseRateLimitRetrySeconds("45"), 45);
  });

  it("classifies offline and server errors with immediate Retry enabled", () => {
    const offline = buildIteChatError({ retryPrompt: "Test", isOffline: true });
    assert.equal(offline.kind, "offline");
    assert.equal(offline.retryAvailableAt, null);
    assert.equal(getRetryRemainingSeconds(offline.retryAvailableAt), 0);

    const server = buildIteChatError({ status: 500, retryPrompt: "Test" });
    assert.equal(server.kind, "server");
    assert.equal(server.retryAvailableAt, null);
  });
});

describe("Safe Markdown & link sanitizer", () => {
  it("allows http/https links and strips dangerous protocols", () => {
    assert.equal(sanitizeChatUrl("https://example.com/path"), "https://example.com/path");
    assert.equal(sanitizeChatUrl("http://localhost:3000/ite"), "http://localhost:3000/ite");
    assert.equal(sanitizeChatUrl("javascript:alert(1)"), null);
    assert.equal(sanitizeChatUrl("data:text/html,<script>"), null);
  });

  it("parses bold, inline code, links, and lists safely", () => {
    const tokens = parseSafeInlineTokens(
      "Review **Unit 2** and run `quiz` at [Portal](https://example.com) or [Bad](javascript:alert(1))"
    );
    assert.ok(tokens.some((t) => t.type === "bold" && t.value === "Unit 2"));
    assert.ok(tokens.some((t) => t.type === "code" && t.value === "quiz"));
    assert.ok(
      tokens.some((t) => t.type === "link" && t.label === "Portal" && t.href === "https://example.com/")
    );
    assert.equal(
      tokens.some((t) => t.type === "link" && t.label === "Bad"),
      false
    );

    const blocks = parseSafeMarkdownBlocks("Plan:\n- Read notes\n- Take quiz\n\n1. First\n2. Second");
    assert.equal(blocks.length, 3);
    assert.equal(blocks[0].type, "paragraph");
    assert.equal(blocks[1].type, "ul");
    assert.equal(blocks[2].type, "ol");
  });
});
