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
`pnpm test:flashcards`, `node --test tests/web-quality/flashcard-sharing.test.cjs`, `pnpm --filter web exec tsc --noEmit`, `pnpm --filter mobile typecheck`.

## Generate from a file (ICS)
- **Web:** Flashcards tab → **Generate from file** (header and empty state). It reuses `ConvertFlashcardsModal` with `source="upload"`: pick a PDF, .pptx, .docx, .txt or .csv up to 25 MB, choose pages/slides, then edit and save.
- **Mobile:** **Generate from a file** at the top of the deck list opens `flashcards/generate.tsx`, which offers an optional page/slide range.
- **API:** `POST /api/flashcards/auto-generate` also accepts `multipart/form-data` (`file`, `action=inspect|generate`, optional `selectedPages` / `selectedSlides` JSON). Only ICS students can use it, and it is rate limited. The file is read in memory and never stored. Saving without an `attachmentId` creates a deck with no course, tagged `auto-generated`.
- **Generator:** `apps/web/src/lib/flashcards/generate.ts`, shared with the course-material "Convert to Flashcards" flow.
  - Definitions ("An array is…", "Term: definition", "X refers to…") get definition questions.
  - Attributions get "Who developed X?".
  - Bullets under a heading become one "What are the key points of X?" card with up to five points per card.
  - Cards keep the order of the document, are deduplicated, and are capped at 300.
  - PowerPoint text keeps one line per bullet.
  - Tests are in `tests/flashcards/flashcard-generate.test.ts`.

## Sharing decks (ICS)
- A student shares a deck with classmates or any ICS student (search by name or student number). **Web:** the **Share** button on a deck. **Mobile:** deck menu, card footer, or the Edit cards screen.
- Recipients see it under **Shared with you** with Preview, Add to my decks and Dismiss options, and also get a notification that links to `/ics/flashcards?tab=shared`.
- **Add to my decks** copies the deck and its cards into the recipient's own decks (tagged `shared`). Each student edits their own copy and keeps their own progress.
- **Storage:** `FlashcardDeckShare` (migration `20261210000000_ics_flashcard_deck_shares`), one row per deck and recipient, with status `PENDING`, `ADDED` or `DISMISSED`.
- **API:**
  - `GET/POST/PATCH/DELETE /api/flashcards/shares`.
  - `GET /api/flashcards/shares/recipients` never returns emails.
- **Access:** every endpoint requires an ICS student. Recipients must be active ICS students; a share can only be sent from your own deck.
- **Tests:** `tests/web-quality/flashcard-sharing.test.cjs`.
