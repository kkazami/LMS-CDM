# ICS companions and assistant

ICS students and instructors get a small companion that lives on the screen and opens the LMS-aware assistant. IBE and ITE keep the classic CdM Assistant (`ChatbotWidget` on web, `ChatbotFAB` on mobile) and `/api/chatbot/message`. Nothing here changes for them.

## Who gets it
- Gate: `apps/web/src/lib/companions/access.ts` (`companionRole`): institute `ics`, with a canonical role of STUDENT or INSTRUCTOR. Admins and other institutes get `null`.
- Web: `components/layout/DashboardLayout.tsx` wraps the shell in `CompanionProvider` and renders `CompanionRoot` instead of `ChatbotWidget`. It's hidden inside native WebViews (`data-native-feature`).
- Mobile: `ChatbotFAB` renders `CompanionLayer` when `isIcsV2 && isCompanionUser(user)`. Tab layouts stay mounted under pushed screens, so only the newest layer draws (no double docks). Companion users have no header chat button (they tap the companion); anything else that sets `useChatbotStore.isOpen` still opens the companion assistant.

## Companions and unlocks
Characters are layered vector art in `packages/companions` (shared, source-only):
- `art.ts`: shapes
- `motion.ts`: idle, blink, sleep and tap reactions
- `persona.ts`: voice lines
- `catalog.ts`: unlocks

| Level | 1 | 3 | 5 | 7 | 10 | 12 | 15 | 18 | 20 |
|---|---|---|---|---|---|---|---|---|---|
| Companion | Pompom | Mochino | Sproutty | Nyanko | Berrybloom | Momo | Pudgemo | Frosti | Mochilune |

- Instructors have all nine.
- The choice and the last celebrated level live in `User.preferences` (`companion_id`, `companion_hidden`, `companion_seen_level`).
- `GET /api/companion` reports `newlyUnlocked` for levels crossed since then. The client celebrates them, then calls `POST /api/companion/seen`.
- On a first visit the current level is recorded, so old unlocks aren't replayed.

## Assistant
- `POST /api/assistant/chat` streams Server-Sent Events: `start`, `sources`, `delta`, `actions`, `error`, `done`.
- Context comes from bounded, caller-scoped Prisma queries chosen by intent (`lib/assistant/context.ts`):
  - Students: deadlines, grades, announcements, CodeLab, level, help.
  - Instructors: classes, submissions to grade, students at risk, help.
- Action chips are built on the server from that data, never from model output. Clients map `kind` to their own routes (`features/companion/actions.ts` on web, `components/companion/actions.ts` on mobile).
- Providers: Gemini, then Groq on failure, with a 45 s timeout. Secrets stay server-only (`GEMINI_API_KEY`, `GROQ_API_KEY`). If neither is set, the route answers 503 "isn't set up".
- Limits:
  - 2,000 characters per message, 12 per minute and 120 per hour per user (persistent `limitAuthenticatedOperation`).
  - 12 turns of history.
  - 40 conversations per user; the oldest are pruned.
- History is saved in `AssistantConversation` / `AssistantMessage` and syncs between web and mobile. Users can delete one chat or all of them.
- Students: the prompt forbids completing graded work (tutoring only). Instructors: drafts only; it can't post or grade.
- Replies are rendered by a small safe Markdown parser (`packages/companions/src/markdown.ts`):
  - no HTML;
  - only `http(s)` or in-app links;
  - tables are turned into lists for phone widths.

## Database
- Migrations:
  - `20261209000000_ics_assistant_conversations`: tables, role check, cascade on user delete.
  - `20261209000100_ics_assistant_grants`: grants for `lms_web_runtime_v1`.
- New tables need explicit grants for the runtime role, or the app gets `permission denied` (42501).

## Interaction
- **Drag:**
  - Drag anywhere; it snaps to the nearest edge and remembers the spot per user. Web: `localStorage` `cdm:companion:v1:<userId>`. Mobile: secure storage `lumina_companion_spot_<userId>`.
  - It keeps clear of the Notes tab and the bottom navigation.
- **Tap:** plays a reaction that never repeats twice in a row.
- **Open chat:**
  - Web: double-click, Enter, or "Ask …" on the bubble.
  - Mobile: tap the companion, then "Ask …" on its bubble (or tap it again while the bubble shows).
- **Menu:**
  - Web: right-click or long-press (touch).
  - Mobile: hold.
  - Options: Chat, Change companion, Tuck away (peeks from the edge; tap to bring back).
- **Keyboard (web):**
  - Space plays.
  - Arrow keys move it.
  - Shift+F10 or the context-menu key opens the menu.
  - Escape closes.
- **Nudges:**
  - A greeting once a day.
  - Each LMS nudge (due soon, XP to the next unlock, submissions to grade) once per session.
- **Sleep:** it dozes after a quiet minute.
- **Reduced motion:** honoured on both platforms (springs become jumps; confetti is skipped).

## Checks
- `pnpm test:companions` (unlock math, gate, route guards, ownership, safe Markdown, action routes, prompt rules).
- `pnpm --filter web exec tsc --noEmit` and `pnpm --filter mobile typecheck`.
- The synthetic mobile fixture (`tests/mobile/fixtures/ics-fixture.cjs`) serves `/api/companion*` and a streamed `/api/assistant/chat` for Expo web previews.
