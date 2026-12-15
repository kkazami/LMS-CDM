import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  canEnableIteDraggableChatbot,
  getNextBlinkDelayMs,
  getNextYawnDelayMs,
  OWL_BLINK_MAX_MS,
  OWL_BLINK_MIN_MS,
  OWL_SLEEP_IDLE_MS,
  OWL_YAWN_MAX_MS,
  OWL_YAWN_MIN_MS,
  resolveOwlEyeState,
  resolveOwlMood,
  shouldOwlSleep,
} from "../ite-chatbot-drag";

describe("ITE Lazy Owl timing logic", () => {
  it("computes blink intervals within 4s to 8s", () => {
    assert.equal(OWL_BLINK_MIN_MS, 4000);
    assert.equal(OWL_BLINK_MAX_MS, 8000);
    assert.equal(getNextBlinkDelayMs(() => 0), 4000);
    assert.equal(getNextBlinkDelayMs(() => 0.5), 6000);
    assert.equal(getNextBlinkDelayMs(() => 1), 8000);
    // Clamps out-of-range random inputs safely
    assert.equal(getNextBlinkDelayMs(() => -0.2), 4000);
    assert.equal(getNextBlinkDelayMs(() => 1.5), 8000);
  });

  it("computes yawn intervals within 22s to 35s", () => {
    assert.equal(OWL_YAWN_MIN_MS, 22000);
    assert.equal(OWL_YAWN_MAX_MS, 35000);
    assert.equal(getNextYawnDelayMs(() => 0), 22000);
    assert.equal(getNextYawnDelayMs(() => 0.5), 28500);
    assert.equal(getNextYawnDelayMs(() => 1), 35000);
  });

  it("sleeps after 45s without interaction and wakes on interaction", () => {
    assert.equal(OWL_SLEEP_IDLE_MS, 45000);
    assert.equal(shouldOwlSleep(1000, 45999), false);
    assert.equal(shouldOwlSleep(1000, 46000), true);
    assert.equal(shouldOwlSleep(1000, 90000), true);
    // Interaction resets lastInteractionMs so owl wakes immediately
    assert.equal(shouldOwlSleep(90000, 90000), false);
  });

  it("resolves mood and eye state priority (drag > thinking > happy > sleep > idle/cue)", () => {
    assert.equal(
      resolveOwlMood({ isDragging: true, isSleeping: true }),
      "drag"
    );
    assert.equal(
      resolveOwlMood({ isDragging: false, isThinking: true, isSleeping: true }),
      "thinking"
    );
    assert.equal(
      resolveOwlMood({ isDragging: false, isHappy: true, isSleeping: false }),
      "happy"
    );
    assert.equal(
      resolveOwlMood({ isDragging: false, isSleeping: true }),
      "sleep"
    );
    assert.equal(
      resolveOwlMood({ isDragging: false, isSleeping: false }),
      "idle"
    );

    assert.equal(resolveOwlEyeState("idle", "none"), "lazy");
    assert.equal(resolveOwlEyeState("idle", "blink"), "blink");
    assert.equal(resolveOwlEyeState("idle", "yawn"), "yawn");
    assert.equal(resolveOwlEyeState("sleep", "blink"), "sleep");
    assert.equal(resolveOwlEyeState("drag", "yawn"), "wide");
    assert.equal(resolveOwlEyeState("thinking", "none"), "thinking");
    assert.equal(resolveOwlEyeState("happy", "none"), "happy");
  });
});

describe("ITE Lazy Owl gating (ITE students only)", () => {
  it("enables owl bubble only for ITE students; ICS, IBE, and ITE teachers get original bubble", () => {
    assert.equal(canEnableIteDraggableChatbot("ite", "STUDENT"), true);
    assert.equal(canEnableIteDraggableChatbot("ics", "STUDENT"), false);
    assert.equal(canEnableIteDraggableChatbot("ibe", "STUDENT"), false);
    assert.equal(canEnableIteDraggableChatbot("ite", "TEACHER"), false);
    assert.equal(canEnableIteDraggableChatbot("ite", "PROFESSOR"), false);
    assert.equal(canEnableIteDraggableChatbot("ite", "ADMIN"), false);
  });

  it("mounts IteLazyOwl exclusively inside the draggableConfig branch of ChatbotWidget", () => {
    const widgetPath = path.resolve(
      process.cwd(),
      "apps/web/src/components/common/ChatbotWidget.tsx"
    );
    const resolvedPath = widgetPath.includes(
      `${path.sep}apps${path.sep}web${path.sep}apps${path.sep}web`
    )
      ? path.resolve(process.cwd(), "src/components/common/ChatbotWidget.tsx")
      : widgetPath;

    const source = readFileSync(resolvedPath, "utf8");
    const defaultStart = source.indexOf("{!isOpen && !draggableConfig && (");
    const dragStart = source.indexOf("{!isOpen && draggableConfig && (");
    const panelStart = source.indexOf("{/* ── Chat panel ── */}");

    assert.ok(defaultStart !== -1 && dragStart > defaultStart && panelStart > dragStart);

    const defaultBranch = source.slice(defaultStart, dragStart);
    const draggableBranch = source.slice(dragStart, panelStart);

    assert.equal(
      defaultBranch.includes("IteLazyOwl"),
      false,
      "Default non-draggable branch must never render IteLazyOwl"
    );
    assert.equal(
      draggableBranch.includes("<IteLazyOwl"),
      true,
      "ITE draggableConfig branch must render IteLazyOwl"
    );
  });
});
