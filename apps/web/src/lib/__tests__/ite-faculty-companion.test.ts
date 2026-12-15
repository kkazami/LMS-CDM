import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  buildIteChatbotStorageKey,
  canEnableIteFacultyCompanion,
  getNextBlinkDelayMs,
  getNextYawnDelayMs,
  HEADER_CLEARANCE_PX,
  resolveIteCompanionVariant,
  resolveOwlEyeState,
  resolveOwlMood,
  shouldOwlSleep,
  snapBubbleToEdge,
  type ViewportMetrics,
} from "../ite-chatbot-drag";
import {
  getFacultyGreetingName,
  ITE_FACULTY_CHAT_SUGGESTIONS,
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

describe("ITE Faculty Companion gating (ITE TEACHER & PROFESSOR only)", () => {
  it("routes ITE students to student-owl, ITE teachers/professors to faculty, and ADMIN/ICS/IBE to null", () => {
    assert.equal(resolveIteCompanionVariant("ite", "STUDENT"), "student-owl");
    assert.equal(resolveIteCompanionVariant("ITE", "student"), "student-owl");

    assert.equal(resolveIteCompanionVariant("ite", "TEACHER"), "faculty");
    assert.equal(resolveIteCompanionVariant("ite", "PROFESSOR"), "faculty");
    assert.equal(resolveIteCompanionVariant("ITE", "professor"), "faculty");
    assert.equal(canEnableIteFacultyCompanion("ite", "TEACHER"), true);
    assert.equal(canEnableIteFacultyCompanion("ite", "PROFESSOR"), true);

    // ADMIN, ICS, IBE, and unknown roles get the original default button (null)
    assert.equal(resolveIteCompanionVariant("ite", "ADMIN"), null);
    assert.equal(resolveIteCompanionVariant("ics", "STUDENT"), null);
    assert.equal(resolveIteCompanionVariant("ics", "TEACHER"), null);
    assert.equal(resolveIteCompanionVariant("ics", "PROFESSOR"), null);
    assert.equal(resolveIteCompanionVariant("ibe", "STUDENT"), null);
    assert.equal(resolveIteCompanionVariant("ibe", "TEACHER"), null);
    assert.equal(resolveIteCompanionVariant("ibe", "PROFESSOR"), null);
    assert.equal(resolveIteCompanionVariant("", "PROFESSOR"), null);
    assert.equal(resolveIteCompanionVariant("ite", null), null);
    assert.equal(canEnableIteFacultyCompanion("ite", "STUDENT"), false);
    assert.equal(canEnableIteFacultyCompanion("ite", "ADMIN"), false);
  });
});

describe("ITE Faculty suggestions & greeting helper", () => {
  it("provides 4 grounded teacher suggestion chips with no ICS or student-only wording", () => {
    assert.equal(ITE_FACULTY_CHAT_SUGGESTIONS.length, 4);
    for (const chip of ITE_FACULTY_CHAT_SUGGESTIONS) {
      assert.ok(chip.trim().length > 10);
      assert.equal(/codelab|pompom|ohmward|ics/i.test(chip), false);
    }
  });

  it("uses first name as-is without inventing a title, and preserves an existing title if present", () => {
    assert.equal(getFacultyGreetingName("Maria Santos"), "Maria");
    assert.equal(getFacultyGreetingName("  Juan Dela Cruz "), "Juan");
    assert.equal(getFacultyGreetingName("Prof. Maria Santos"), "Prof. Maria");
    assert.equal(getFacultyGreetingName("Professor Elena Reyes"), "Professor Elena");
    assert.equal(getFacultyGreetingName("Dr. Jose Rizal"), "Dr. Jose");
    assert.equal(getFacultyGreetingName(""), null);
    assert.equal(getFacultyGreetingName(null), null);
  });
});

describe("ITE Faculty companion timing, storage scoping, and teacher clamp", () => {
  it("shares the pure timing helpers (4-8s blink, 22-35s yawn, 45s sleep)", () => {
    assert.equal(getNextBlinkDelayMs(() => 0), 4000);
    assert.equal(getNextBlinkDelayMs(() => 1), 8000);
    assert.equal(getNextYawnDelayMs(() => 0), 22000);
    assert.equal(getNextYawnDelayMs(() => 1), 35000);
    assert.equal(shouldOwlSleep(0, 44999), false);
    assert.equal(shouldOwlSleep(0, 45000), true);
    assert.equal(resolveOwlMood({ isDragging: true, isSleeping: true }), "drag");
    assert.equal(resolveOwlMood({ isDragging: false, isThinking: true, isSleeping: false }), "thinking");
    assert.equal(resolveOwlEyeState("thinking", "none"), "thinking");
  });

  it("scopes teacher storage keys per institute and user id and clamps without student ribbon offset", () => {
    assert.equal(buildIteChatbotStorageKey("prof-42", "ITE"), "ite-chatbot-pos:ite:prof-42");

    const desktop: ViewportMetrics = {
      width: 1280,
      height: 800,
      bubbleSize: 64,
      isDesktop: true,
    };
    // Teachers pass avoidRightTab = false, so top-right clamps at HEADER_CLEARANCE_PX (below Topbar menus)
    const snapped = snapBubbleToEdge(1200, HEADER_CLEARANCE_PX, desktop, false);
    assert.equal(snapped.side, "right");
    assert.equal(snapped.y, HEADER_CLEARANCE_PX);
  });
});

describe("Isolation: IteChatPanel defaults to student-owl and ChatbotWidget default path stays unchanged", () => {
  it("keeps student-owl as the default IteChatPanel variant and keeps !draggableConfig untouched", () => {
    const panelSource = readWebFile("apps/web/src/components/institute/ite/IteChatPanel.tsx");
    assert.ok(
      panelSource.includes('variant = "student-owl"'),
      "IteChatPanel must default to student-owl so student behavior is unchanged"
    );

    const widgetSource = readWebFile("apps/web/src/components/common/ChatbotWidget.tsx");
    const defaultBubbleStart = widgetSource.indexOf("{!isOpen && !draggableConfig && (");
    const dragBubbleStart = widgetSource.indexOf("{!isOpen && draggableConfig && (");
    const defaultPanelStart = widgetSource.indexOf("{isOpen && !draggableConfig && (");

    assert.ok(defaultBubbleStart !== -1 && dragBubbleStart > defaultBubbleStart);
    assert.ok(defaultPanelStart > dragBubbleStart);

    const defaultBubble = widgetSource.slice(defaultBubbleStart, dragBubbleStart);
    const defaultPanel = widgetSource.slice(defaultPanelStart);

    assert.equal(defaultBubble.includes("IteFacultyCompanion"), false);
    assert.equal(defaultPanel.includes("IteFacultyCompanion"), false);
    assert.ok(widgetSource.includes('draggableConfig.variant === "faculty"'));
    assert.ok(widgetSource.includes('"Open ITE Faculty Assistant"'));
  });

  it("renders the 3/4-profile capybara companion art with blocky head, low rear ear twitch, glasses, scarf, and yawn teeth, and zero whale remnants", () => {
    const compSource = readWebFile("apps/web/src/components/institute/ite/IteFacultyCompanion.tsx");
    const cssSource = readWebFile("apps/web/src/components/institute/ite/IteFacultyCompanion.module.css");

    // No whale-specific art or CSS tokens remain
    assert.equal(/whale|spout|flipper|fluke/i.test(compSource), false);
    assert.equal(/whale|spout|flipper|fluke/i.test(cssSource), false);

    // Capybara details present: blocky head group, low rear ear twitch, ITE blue glasses, scarf, whisker dots, thinking glint, yawn front teeth
    assert.ok(compSource.includes("styles.headGroup"));
    assert.ok(compSource.includes("styles.earRear"));
    assert.ok(compSource.includes("var(--capy-glasses)"));
    assert.ok(compSource.includes("var(--capy-scarf)"));
    assert.ok(compSource.includes("var(--capy-whisker)"));
    assert.ok(compSource.includes("styles.glassesGlint"));
    assert.ok(compSource.includes("Two front capybara teeth"));
    assert.ok(cssSource.includes("@keyframes capy-ear-twitch"));
    assert.ok(cssSource.includes("@keyframes capy-glint"));
  });
});
