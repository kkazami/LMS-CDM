import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  COMPANIONS, COMPANION_IDS, REACTIONS, SIGNATURE, isCompanionId, nextReaction, nextUnlock, resolveCompanion,
  unlockedBetween, unlockedCompanions,
} from "../../packages/companions/src/index";
import { inlineText, isSafeHref, parseMarkdown } from "../../packages/companions/src/markdown";
import { canUseCompanionFor, companionRole } from "../../apps/web/src/lib/companions/access";
import { actionHref } from "../../apps/web/src/features/companion/actions";
import { actionRoute } from "../../apps/mobile/src/components/companion/actions";
import { buildSystemPrompt, conversationTitle } from "../../apps/web/src/lib/assistant/prompt";

const root = path.resolve(__dirname, "../..");

test("companions unlock at levels 1, 3, 5, 7, 10, 12, 15, 18 and 20 in the agreed order", () => {
  assert.deepEqual(
    COMPANIONS.map((c) => [c.id, c.unlockLevel]),
    [["pompom", 1], ["mochino", 3], ["sproutty", 5], ["nyanko", 7], ["berrybloom", 10], ["momo", 12], ["pudgemo", 15], ["frosti", 18], ["mochilune", 20]],
  );
  assert.deepEqual(unlockedCompanions(1, "STUDENT"), ["pompom"]);
  assert.deepEqual(unlockedCompanions(4, "STUDENT"), ["pompom", "mochino"]);
  assert.equal(unlockedCompanions(19, "STUDENT").length, 8);
  assert.equal(unlockedCompanions(20, "STUDENT").length, 9);
  assert.equal(nextUnlock(4, "STUDENT")?.id, "sproutty");
  assert.equal(nextUnlock(20, "STUDENT"), null);
});

test("instructors have every companion unlocked from the start", () => {
  assert.deepEqual(unlockedCompanions(1, "INSTRUCTOR"), [...COMPANION_IDS]);
  assert.equal(nextUnlock(1, "INSTRUCTOR"), null);
  assert.equal(resolveCompanion("mochilune", 1, "INSTRUCTOR"), "mochilune");
});

test("a locked or unknown choice falls back to an unlocked companion", () => {
  assert.equal(resolveCompanion("mochilune", 4, "STUDENT"), "pompom");
  assert.equal(resolveCompanion("not-a-companion", 9, "STUDENT"), "pompom");
  assert.equal(resolveCompanion("mochino", 4, "STUDENT"), "mochino");
  assert.equal(isCompanionId("__proto__"), false);
});

test("level-ups report only the companions crossed", () => {
  assert.deepEqual(unlockedBetween(4, 7), ["sproutty", "nyanko"]);
  assert.deepEqual(unlockedBetween(7, 7), []);
  assert.deepEqual(unlockedBetween(2, 3), ["mochino"]);
});

test("every companion has signature reactions and tap reactions never repeat back to back", () => {
  for (const id of COMPANION_IDS) {
    assert.ok(SIGNATURE[id].length > 0, `${id} has signature reactions`);
    for (const r of SIGNATURE[id]) assert.ok(REACTIONS[r], `${id}: ${r} exists`);
    let previous = null as null | ReturnType<typeof nextReaction>["id"];
    for (let i = 0; i < 40; i++) {
      const next = nextReaction(id, previous).id;
      assert.notEqual(next, previous);
      previous = next;
    }
  }
});

test("companions are limited to ICS students and instructors", () => {
  assert.equal(companionRole({ role: "STUDENT", institute: { code: "ics" } }), "STUDENT");
  assert.equal(companionRole({ role: "PROFESSOR", institute: { code: "ICS" } }), "INSTRUCTOR");
  assert.equal(companionRole({ role: "TEACHER", institute: { code: "ics" } }), "INSTRUCTOR");
  assert.equal(companionRole({ role: "ADMIN", institute: { code: "ics" } }), null);
  assert.equal(companionRole({ role: "STUDENT", institute: { code: "ibe" } }), null);
  assert.equal(companionRole({ role: "PROFESSOR", institute: { code: "ite" } }), null);
  assert.equal(companionRole(null), null);
  assert.equal(canUseCompanionFor("ite", "STUDENT"), false);
  assert.equal(canUseCompanionFor("ics", "STUDENT"), true);
});

test("every companion and assistant API route verifies the session and the ICS gate", () => {
  const dirs = ["apps/web/src/app/api/companion", "apps/web/src/app/api/assistant"];
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === "route.ts") files.push(full);
    }
  };
  for (const dir of dirs) walk(path.join(root, dir));
  assert.ok(files.length >= 5, "expected the companion, seen, chat and conversations routes");
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    const handlers = source.match(/export async function (GET|POST|PATCH|DELETE)/g) ?? [];
    assert.ok(handlers.length > 0, `${file} exports a handler`);
    assert.equal((source.match(/companionActor\(/g) ?? []).length >= 1, true, `${file} calls companionActor`);
    assert.equal((source.match(/denyLegacyApi\(/g) ?? []).length, handlers.length, `${file} guards every handler`);
  }
  const actor = fs.readFileSync(path.join(root, "apps/web/src/lib/companions/api.ts"), "utf8");
  assert.match(actor, /getSessionFromRequest/);
  assert.match(actor, /mutationOriginAllowed/);
  assert.match(actor, /companionRole/);
});

test("conversation routes only read the caller's own conversations", () => {
  const source = fs.readFileSync(path.join(root, "apps/web/src/lib/assistant/conversations.ts"), "utf8");
  assert.match(source, /findFirst\(\{ where: \{ id: conversationId, userId \}/);
  assert.match(source, /deleteMany\(\{ where: \{ id: \{ in: [^}]+\}, userId \}/);
  const byId = fs.readFileSync(path.join(root, "apps/web/src/app/api/assistant/conversations/[conversationId]/route.ts"), "utf8");
  assert.match(byId, /ownedConversation\(user\.id/);
});

test("assistant replies render safely: no HTML, only http(s) or in-app links, tables become lists", () => {
  assert.equal(isSafeHref("https://example.edu/x"), true);
  assert.equal(isSafeHref("/ics/grades"), true);
  assert.equal(isSafeHref("javascript:alert(1)"), false);
  assert.equal(isSafeHref("//evil.example"), false);
  assert.equal(isSafeHref("data:text/html,hi"), false);

  const link = parseMarkdown("[click](javascript:alert(1))")[0];
  assert.equal(link.type, "paragraph");
  assert.ok(link.type === "paragraph" && link.children.every((n) => n.type !== "link"));

  const html = parseMarkdown("<img src=x onerror=alert(1)>")[0];
  assert.ok(html.type === "paragraph" && html.children.every((n) => n.type === "text"));

  const table = parseMarkdown("| Day | Task |\n|---|---|\n| **Mon** | Review <br>• Quiz |");
  assert.equal(table.length, 1);
  assert.equal(table[0].type, "list");
  assert.ok(table[0].type === "list" && inlineText(table[0].items[0]) === "Mon — Review; Quiz");
});

test("assistant actions map to real web and native routes", () => {
  const assignment = { kind: "assignment", label: "Open", courseId: "c/1", itemId: "i 2" } as const;
  assert.equal(actionHref(assignment, "ics"), "/ics/courses/c%2F1/classwork/i%202");
  assert.equal(actionHref({ kind: "companions", label: "See" }, "ics"), null);
  assert.equal(actionHref({ kind: "codelab", label: "CodeLab" }, "ics"), "/ics/activities/codelab");
  assert.equal(actionRoute(assignment, false), "/student/courses/c%2F1/assignment/i%202");
  assert.equal(actionRoute(assignment, true), "/teacher/courses/c%2F1?initialTab=CLASSWORK");
  assert.equal(actionRoute({ kind: "help", label: "Help" }, false), "/student/feature?feature=help");
  for (const route of [actionRoute({ kind: "grades", label: "" }, false), actionRoute({ kind: "calendar", label: "" }, false), actionRoute({ kind: "announcements", label: "" }, false)]) {
    const file = path.join(root, "apps/mobile/app/(student)", route!.replace("/student/", "student/") + ".tsx");
    const index = path.join(root, "apps/mobile/app/(student)", route!.replace("/student/", "student/"), "index.tsx");
    assert.ok(fs.existsSync(file) || fs.existsSync(index), `${route} exists in the mobile app`);
  }
});

test("the assistant prompt keeps students' work their own and grounds facts in LMS data", () => {
  const student = buildSystemPrompt({ role: "STUDENT", name: "Alex Cruz", companionId: "nyanko", context: "Deadlines: Lab 1 due Dec 9.", now: new Date("2026-12-07T02:00:00Z") });
  assert.match(student, /You are Nyanko/);
  assert.match(student, /chatting with Alex/);
  assert.match(student, /never complete graded work/);
  assert.match(student, /ONLY from the LMS DATA/);
  assert.match(student, /Never use tables or HTML/);
  assert.match(student, /Lab 1 due Dec 9/);
  assert.match(student, /December 7, 2026/);
  const instructor = buildSystemPrompt({ role: "INSTRUCTOR", name: "Prof Reyes", companionId: "pompom", context: "" });
  assert.doesNotMatch(instructor, /never complete graded work/);
  assert.match(instructor, /You cannot post, grade or change anything yourself/);
  assert.equal(conversationTitle("  What's due\n this week?  "), "What's due this week?");
  assert.ok(conversationTitle("x".repeat(100)).length <= 58);
});

test("mobile drag gesture callbacks call only worklet-safe code (a plain JS call there crashes the app)", () => {
  const source = fs.readFileSync(path.join(root, "apps/mobile/src/components/companion/CompanionDock.tsx"), "utf8");
  const start = source.indexOf("usePanGesture({");
  assert.ok(start > 0, "CompanionDock uses usePanGesture");
  let depth = 0, end = start + "usePanGesture(".length;
  for (; end < source.length; end++) {
    if (source[end] === "{") depth++;
    else if (source[end] === "}" && --depth === 0) break;
  }
  const gesture = source.slice(start, end);
  const imported = /import \{([^}]+)\} from '@lms\/companions'/.exec(source)?.[1].split(",").map((s) => s.trim().replace(/^type\s+/, "")) ?? [];
  for (const name of imported) assert.equal(gesture.includes(`${name}(`), false, `${name}() is not a worklet`);
  const calls = [...gesture.matchAll(/\b([A-Za-z_$][\w$]*)\(/g)].map((m) => m[1]);
  const allowed = new Set(["usePanGesture", "onBegin", "onActivate", "onUpdate", "onDeactivate", "max", "min", "withTiming", "withSpring", "scheduleOnRN"]);
  assert.deepEqual(calls.filter((c) => !allowed.has(c)), [], "only Math, Reanimated helpers and scheduleOnRN run inside the gesture");
});
