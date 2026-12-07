# ICS flashcard review

ICS students get a Bad / OK / Good review session with spaced repetition, on web (`components/flashcards/IcsReviewSession.tsx`, opened from "Flashcards" in `StudyMode`) and mobile (`components/institute/IcsFlashcardSession.tsx` with `FlashcardPractice` in review mode, behind `isIcsV2`). IBE and ITE keep the classic flow; Multiple Choice and True/False are unchanged.

## Logic (shared)
`packages/types/src/flashcard-review.ts` holds pure functions both apps and the API use:
- `nextSchedule`:
  - Bad: due again in 10 minutes and resets the streak.
  - OK: due sooner than Good (12 hours, then 1.2× the last gap).
  - Good: 2 days, 6 days, then the gap × ease.
  - Ease, streak and the last 20 ratings are kept.
- `buildStudyQueue`:
  - Filters by Bad / OK / Good / Unrated.
  - Sorts by Smart, Random, Newest or Oldest.
  - Smart order: due cards first (weakest rating, most overdue and shakiest history on top), then new cards, then cards not due yet.
- `requeueGap`: within a session, Bad comes back 3 cards later and OK 7 cards later, at most twice each.
- `compareTypedAnswer`: word-level comparison for typing mode (match / close / miss), which suggests a rating.
- `summarizeReview`: counts reviewed, mastered (Good twice in a row), due, and each rating.

## Storage
- No schema change. `POST /api/flashcards/progress` accepts an optional `rating` (`bad|ok|good`) next to the legacy `selfRating`.
- The schedule is saved as JSON in `FlashcardProgress.lastAnswer`.
- `status` stays `correct` (Good) or `incorrect` (Bad/OK), so older screens and deck mastery still work.
- Older clients and older progress (`knew_it` / `still_learning`) are read as Good / Bad.
- Mobile queues ratings offline (`lib/flashcard-queue.ts`) and sends both fields, so an older backend still accepts them.

## Interaction
- **Flip and rate:** tap the card (or press Space) to flip, and tap again to return to the question. Rate with the buttons; on web, keys 1 · 2 · 3 also work.
- **Swipe:** right = Good, left = Bad, with a live tint, a stamp and the button growing while you drag.
- **Moving between cards:** Previous and Skip move between cards. Skip is disabled while the answer shows, so a card can't be skipped mid-rating.
- **Options:** Swap sides (answer → question) and Type your answer (check, then compare).
- **Tags:** tags belong to decks, so the tag filter is on the deck list (web Filters panel, mobile chip row). Cards don't have tags of their own; adding them would need a database change.

## Checks
`pnpm test:flashcards`, `pnpm --filter web exec tsc --noEmit`, `pnpm --filter mobile typecheck`.
