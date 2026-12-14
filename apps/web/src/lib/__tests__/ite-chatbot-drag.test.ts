import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  avoidRightRibbonZone,
  buildIteChatbotStorageKey,
  canEnableIteDraggableChatbot,
  clampBubblePosition,
  DESKTOP_BOTTOM_CLEARANCE_PX,
  DESKTOP_EDGE_MARGIN_PX,
  DRAG_THRESHOLD_PX,
  hasExceededDragThreshold,
  HEADER_CLEARANCE_PX,
  MOBILE_BOTTOM_CLEARANCE_PX,
  MOBILE_EDGE_MARGIN_PX,
  readStoredChatbotPosition,
  resolveStoredPosition,
  RIGHT_RIBBON_CLEARANCE_PX,
  snapBubbleToEdge,
  writeStoredChatbotPosition,
  type StorageLike,
  type ViewportMetrics,
} from "../ite-chatbot-drag";

const DESKTOP: ViewportMetrics = {
  width: 1280,
  height: 800,
  bubbleSize: 56,
  isDesktop: true,
};

const MOBILE: ViewportMetrics = {
  width: 390,
  height: 844,
  bubbleSize: 48,
  isDesktop: false,
};

describe("ITE Draggable Chatbot gating and storage key", () => {
  it("enables only for ITE students", () => {
    assert.equal(canEnableIteDraggableChatbot("ite", "STUDENT"), true);
    assert.equal(canEnableIteDraggableChatbot("ITE", "student"), true);
    assert.equal(canEnableIteDraggableChatbot("ics", "STUDENT"), false);
    assert.equal(canEnableIteDraggableChatbot("ibe", "STUDENT"), false);
    assert.equal(canEnableIteDraggableChatbot("ite", "TEACHER"), false);
    assert.equal(canEnableIteDraggableChatbot("ite", "PROFESSOR"), false);
    assert.equal(canEnableIteDraggableChatbot("ite", "ADMIN"), false);
    assert.equal(canEnableIteDraggableChatbot(null, "STUDENT"), false);
  });

  it("scopes storage key by institute and user id", () => {
    assert.equal(buildIteChatbotStorageKey("user-123", "ITE"), "ite-chatbot-pos:ite:user-123");
    assert.equal(buildIteChatbotStorageKey("user-456", "ite"), "ite-chatbot-pos:ite:user-456");
    assert.equal(buildIteChatbotStorageKey(undefined, "ite"), "ite-chatbot-pos:ite:anon");
  });
});

describe("Drag threshold (6px)", () => {
  it("stays false below 6px and turns true at or above 6px", () => {
    assert.equal(DRAG_THRESHOLD_PX, 6);
    assert.equal(hasExceededDragThreshold(100, 100, 100, 100), false);
    assert.equal(hasExceededDragThreshold(100, 100, 105, 100), false);
    assert.equal(hasExceededDragThreshold(100, 100, 104, 104), false); // hypot ~5.66
    assert.equal(hasExceededDragThreshold(100, 100, 106, 100), true);
    assert.equal(hasExceededDragThreshold(100, 100, 105, 104), true); // hypot ~6.40
  });
});

describe("Clamping, edge snapping, and top-right hanging ribbon clearance", () => {
  it("clamps inside header, bottom nav/safe area, and horizontal margins", () => {
    const topLeft = clampBubblePosition(-50, -10, DESKTOP);
    assert.equal(topLeft.x, DESKTOP_EDGE_MARGIN_PX);
    assert.equal(topLeft.y, HEADER_CLEARANCE_PX);

    const bottomRight = clampBubblePosition(5000, 5000, DESKTOP);
    assert.equal(bottomRight.x, DESKTOP.width - DESKTOP_EDGE_MARGIN_PX - DESKTOP.bubbleSize);
    assert.equal(bottomRight.y, DESKTOP.height - DESKTOP_BOTTOM_CLEARANCE_PX - DESKTOP.bubbleSize);

    const mobileBottom = clampBubblePosition(5000, 5000, MOBILE);
    assert.equal(mobileBottom.x, MOBILE.width - MOBILE_EDGE_MARGIN_PX - MOBILE.bubbleSize);
    assert.equal(mobileBottom.y, MOBILE.height - MOBILE_BOTTOM_CLEARANCE_PX - MOBILE.bubbleSize);
  });

  it("snaps to the nearest left or right edge on release", () => {
    const leftSnap = snapBubbleToEdge(200, 200, DESKTOP, true);
    assert.equal(leftSnap.side, "left");
    assert.equal(leftSnap.x, DESKTOP_EDGE_MARGIN_PX);

    const rightSnap = snapBubbleToEdge(900, 200, DESKTOP, true);
    assert.equal(rightSnap.side, "right");
    assert.equal(rightSnap.x, DESKTOP.width - DESKTOP_EDGE_MARGIN_PX - DESKTOP.bubbleSize);
  });

  it("allows using the middle right edge freely while keeping clear of the top-right hanging ribbon", () => {
    // Middle of the right edge (where the old drawer tab used to be) is now completely usable
    const midY = Math.round(DESKTOP.height * 0.54);
    const midRightSnap = snapBubbleToEdge(1100, midY, DESKTOP, true);
    assert.equal(midRightSnap.side, "right");
    assert.equal(midRightSnap.y, midY);

    // Top-right corner is pushed below the hanging ribbon zone
    const topRightY = avoidRightRibbonZone(HEADER_CLEARANCE_PX, DESKTOP);
    assert.equal(topRightY, RIGHT_RIBBON_CLEARANCE_PX);

    const topRightSnap = snapBubbleToEdge(1100, HEADER_CLEARANCE_PX, DESKTOP, true);
    assert.equal(topRightSnap.side, "right");
    assert.equal(topRightSnap.y, RIGHT_RIBBON_CLEARANCE_PX);

    // Top-left corner is NOT pushed down since the ribbon is on the right
    const topLeftSnap = snapBubbleToEdge(50, HEADER_CLEARANCE_PX, DESKTOP, true);
    assert.equal(topLeftSnap.side, "left");
    assert.equal(topLeftSnap.y, HEADER_CLEARANCE_PX);
  });

  it("defaults to bottom-right when stored position is null and re-clamps on resize", () => {
    const def = resolveStoredPosition(null, DESKTOP, true);
    assert.equal(def.side, "right");
    assert.equal(def.x, DESKTOP.width - DESKTOP_EDGE_MARGIN_PX - DESKTOP.bubbleSize);
    assert.equal(def.y, DESKTOP.height - DESKTOP_BOTTOM_CLEARANCE_PX - DESKTOP.bubbleSize);

    const resized = resolveStoredPosition({ side: "right", yRatio: 0.9 }, MOBILE, true);
    assert.equal(resized.side, "right");
    assert.equal(resized.x, MOBILE.width - MOBILE_EDGE_MARGIN_PX - MOBILE.bubbleSize);
    assert.ok(resized.y >= HEADER_CLEARANCE_PX);
    assert.ok(resized.y <= MOBILE.height - MOBILE_BOTTOM_CLEARANCE_PX - MOBILE.bubbleSize);
  });
});

describe("localStorage read/write safety fallbacks", () => {
  it("reads and writes valid stored positions", () => {
    const map = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, v),
    };

    writeStoredChatbotPosition("ite-chatbot-pos:ite:u1", { side: "left", yRatio: 0.35 }, storage);
    const read = readStoredChatbotPosition("ite-chatbot-pos:ite:u1", storage);
    assert.deepEqual(read, { side: "left", yRatio: 0.35 });
  });

  it("returns null on malformed JSON, invalid values, missing storage, or throwing storage", () => {
    const badJsonStorage: StorageLike = {
      getItem: () => "{not-json",
      setItem: () => {},
    };
    assert.equal(readStoredChatbotPosition("k", badJsonStorage), null);

    const invalidShapeStorage: StorageLike = {
      getItem: () => JSON.stringify({ side: "top", yRatio: "NaN" }),
      setItem: () => {},
    };
    assert.equal(readStoredChatbotPosition("k", invalidShapeStorage), null);

    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    assert.equal(readStoredChatbotPosition("k", throwingStorage), null);
    assert.doesNotThrow(() =>
      writeStoredChatbotPosition("k", { side: "right", yRatio: 0.5 }, throwingStorage)
    );
    assert.equal(readStoredChatbotPosition("k", null), null);
  });
});

describe("ChatbotWidget default non-draggable path stays unchanged", () => {
  it("renders the exact original fixed bubble branch when draggableConfig is omitted", () => {
    const widgetPath = path.resolve(
      process.cwd(),
      "apps/web/src/components/common/ChatbotWidget.tsx"
    );
    // Support running from repo root or from apps/web
    const resolvedPath = widgetPath.includes(`${path.sep}apps${path.sep}web${path.sep}apps${path.sep}web`)
      ? path.resolve(process.cwd(), "src/components/common/ChatbotWidget.tsx")
      : widgetPath;

    const source = readFileSync(resolvedPath, "utf8");

    // Verify the exact default non-draggable branch is preserved verbatim
    assert.ok(
      source.includes("{!isOpen && !draggableConfig && ("),
      "Expected dedicated default branch when draggableConfig is omitted"
    );
    assert.ok(
      source.includes(
        'className="fixed bottom-[calc(68px+env(safe-area-inset-bottom,0px))] right-4 lg:bottom-6 lg:right-6 z-[60] flex items-center justify-center h-12 w-12 sm:h-14 sm:w-14 rounded-full shadow-lg transition-all duration-300 hover:scale-110 hover:shadow-xl cursor-pointer touch-manipulation active:scale-95"'
      ),
      "Default bubble classes must remain identical to main"
    );
    assert.ok(
      source.includes("onClick={() => setIsOpen(true)}"),
      "Default bubble onClick must remain identical to main"
    );
  });
});
