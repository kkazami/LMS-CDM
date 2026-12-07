import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  buildStudyQueue, compareTypedAnswer, isMastered, nextSchedule, progressAfterRating, readSchedule, requeueGap, reviewPriority, summarizeReview,
} from "../../packages/types/src/flashcard-review";

const root = path.resolve(__dirname, "../..");
const now = new Date("2026-12-07T08:00:00Z");
const DAY = 86_400_000;
const card = (id: string, progress?: ReturnType<typeof progressAfterRating>, createdAt = "2026-12-01T00:00:00Z", orderIndex = 0) =>
  ({ id, progress, createdAt, orderIndex });

test("Bad comes back in minutes, OK sooner than Good, Good spaces out", () => {
  const bad = nextSchedule(null, "bad", now);
  assert.equal(Date.parse(bad.dueAt) - now.getTime(), 10 * 60_000);
  const ok = nextSchedule(null, "ok", now);
  const good = nextSchedule(null, "good", now);
  assert.ok(Date.parse(ok.dueAt) < Date.parse(good.dueAt));
  const good2 = nextSchedule(good, "good", now);
  const good3 = nextSchedule(good2, "good", now);
  assert.deepEqual([good.intervalDays, good2.intervalDays], [2, 6]);
  assert.ok(good3.intervalDays > good2.intervalDays);
  assert.equal(nextSchedule(good3, "bad", now).streak, 0, "a lapse resets the streak");
  assert.equal(isMastered(good), false);
  assert.equal(isMastered(good2), true);
  assert.equal(good3.history.length, 3);
});

test("older two-button progress still reads as Good or Bad", () => {
  const legacy = readSchedule({ status: "correct", attemptCount: 2, lastAnswer: "knew_it", lastReviewedAt: "2026-12-01T00:00:00Z" });
  assert.equal(legacy?.rating, "good");
  assert.equal(readSchedule({ status: "incorrect", attemptCount: 1, lastAnswer: "still_learning", lastReviewedAt: null })?.rating, "bad");
  assert.equal(readSchedule({ status: "unseen", attemptCount: 0, lastAnswer: "", lastReviewedAt: null }), null);
  assert.equal(readSchedule({ status: "correct", attemptCount: 1, lastAnswer: "{not json", lastReviewedAt: null })?.rating, "good");
});

test("smart order puts due weak cards first, then new cards, then cards not due yet", () => {
  const dueBad = card("due-bad", progressAfterRating(undefined, "bad", new Date(now.getTime() - DAY)));
  const dueOk = card("due-ok", progressAfterRating(undefined, "ok", new Date(now.getTime() - 2 * DAY)));
  const fresh = card("new");
  const later = card("later", progressAfterRating(undefined, "good", now));
  const order = buildStudyQueue([later, fresh, dueOk, dueBad], { sort: "smart", now, random: () => 0 }).map(c => c.id);
  assert.deepEqual(order, ["due-bad", "due-ok", "new", "later"]);
  assert.ok(reviewPriority(readSchedule(dueBad.progress), now) > reviewPriority(null, now));
});

test("filters by rating and sorts by date", () => {
  const cards = [card("a", progressAfterRating(undefined, "good", now), "2026-12-03T00:00:00Z"), card("b", undefined, "2026-12-01T00:00:00Z"), card("c", progressAfterRating(undefined, "bad", now), "2026-12-05T00:00:00Z")];
  assert.deepEqual(buildStudyQueue(cards, { ratings: ["unrated", "bad"], sort: "oldest" }).map(c => c.id), ["b", "c"]);
  assert.deepEqual(buildStudyQueue(cards, { sort: "newest" }).map(c => c.id), ["c", "a", "b"]);
  assert.equal(buildStudyQueue(cards, { sort: "random", random: () => 0.5 }).length, 3);
  const summary = summarizeReview(cards, now);
  assert.deepEqual([summary.total, summary.reviewed, summary.unrated, summary.good, summary.bad], [3, 2, 1, 1, 1]);
});

test("weak cards are requeued within the session", () => {
  assert.equal(requeueGap("bad"), 3);
  assert.equal(requeueGap("ok"), 7);
  assert.equal(requeueGap("good"), null);
});

test("typed answers are compared by words, ignoring case and punctuation", () => {
  assert.equal(compareTypedAnswer("Retrieving information strengthens memory!", "Retrieving information strengthens memory.").verdict, "match");
  assert.equal(compareTypedAnswer("it strengthens memory", "Retrieving information strengthens memory.").verdict, "close");
  assert.equal(compareTypedAnswer("bananas", "Retrieving information strengthens memory.").suggested, "bad");
  assert.equal(compareTypedAnswer("   ", "anything").verdict, "miss");
});

test("the progress route keeps the session, ownership and legacy contract", () => {
  const source = fs.readFileSync(path.join(root, "apps/web/src/app/api/flashcards/progress/route.ts"), "utf8");
  assert.match(source, /denyLegacyApi\(/);
  assert.match(source, /requireWorkspaceSession\(\)/);
  assert.match(source, /creatorId: session\.user\.id/);
  assert.match(source, /selfRating: z\.enum\(\["knew_it", "still_learning"\]\)/);
  assert.match(source, /rating: z\.enum\(\["bad", "ok", "good"\]\)\.optional\(\)/);
});
