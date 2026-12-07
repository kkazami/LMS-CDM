import type { FlashcardCard, FlashcardCardProgress } from './flashcard';

/**
 * ICS flashcard review: Bad / OK / Good self-ratings with spaced repetition.
 * Pure functions shared by the web route, the web study screen and the mobile app.
 * The schedule is stored as JSON in FlashcardProgress.lastAnswer, so no schema change is needed;
 * `status` stays "correct" (Good) or "incorrect" (Bad/OK) for older screens.
 */
export type FlashcardRating = 'bad' | 'ok' | 'good';
export type FlashcardRatingFilter = FlashcardRating | 'unrated';
export type FlashcardSort = 'smart' | 'random' | 'newest' | 'oldest';

export const FLASHCARD_RATINGS: readonly FlashcardRating[] = ['bad', 'ok', 'good'];
export const FLASHCARD_RATING_LABEL: Record<FlashcardRatingFilter, string> = { bad: 'Bad', ok: 'OK', good: 'Good', unrated: 'Unrated' };
export const FLASHCARD_SORT_LABEL: Record<FlashcardSort, string> = { smart: 'Smart', random: 'Random', newest: 'Newest first', oldest: 'Oldest first' };

export interface FlashcardSchedule {
  v: 1;
  rating: FlashcardRating;
  /** Good ratings in a row. */
  streak: number;
  ease: number;
  intervalDays: number;
  dueAt: string;
  reviews: number;
  /** The latest ratings, oldest first (at most 20). */
  history: { r: FlashcardRating; at: string }[];
}

const DAY = 86_400_000;
const HISTORY = 20;

export function isFlashcardRating(value: unknown): value is FlashcardRating {
  return value === 'bad' || value === 'ok' || value === 'good';
}

/** Reads the saved schedule, including progress saved by the older two-button flow. */
export function readSchedule(progress?: { status: string; attemptCount?: number; lastAnswer?: string | null; lastReviewedAt?: string | null } | null): FlashcardSchedule | null {
  if (!progress || progress.status === 'unseen') return null;
  const raw = progress.lastAnswer ?? '';
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as Partial<FlashcardSchedule>;
      if (parsed.v === 1 && isFlashcardRating(parsed.rating) && typeof parsed.dueAt === 'string') {
        return {
          v: 1,
          rating: parsed.rating,
          streak: Math.max(0, Number(parsed.streak) || 0),
          ease: clamp(Number(parsed.ease) || 2.5, 1.3, 3),
          intervalDays: Math.max(0, Number(parsed.intervalDays) || 0),
          dueAt: parsed.dueAt,
          reviews: Math.max(0, Number(parsed.reviews) || 0),
          history: Array.isArray(parsed.history) ? parsed.history.filter(h => h && isFlashcardRating(h.r) && typeof h.at === 'string').slice(-HISTORY) : [],
        };
      }
    } catch { /* fall through to the legacy reading */ }
  }
  if (progress.status !== 'correct' && progress.status !== 'incorrect') return null;
  const good = progress.status === 'correct';
  const at = progress.lastReviewedAt ?? new Date(0).toISOString();
  const interval = good ? 1 : 0;
  return {
    v: 1, rating: good ? 'good' : 'bad', streak: good ? 1 : 0, ease: 2.5, intervalDays: interval,
    dueAt: new Date(Date.parse(at) + interval * DAY).toISOString(), reviews: progress.attemptCount ?? 1,
    history: [{ r: good ? 'good' : 'bad', at }],
  };
}

/**
 * The next schedule after a rating.
 * Bad: back in ~10 minutes. OK: sooner than Good (about 1.2× the last gap). Good: 2 days, 6 days, then the gap × ease.
 */
export function nextSchedule(previous: FlashcardSchedule | null, rating: FlashcardRating, now = new Date()): FlashcardSchedule {
  const prev = previous ?? { streak: 0, ease: 2.5, intervalDays: 0, reviews: 0, history: [] as FlashcardSchedule['history'] };
  let { streak, ease } = prev;
  let interval: number;
  let dueMs: number;
  if (rating === 'bad') {
    streak = 0; ease = clamp(ease - 0.2, 1.3, 3); interval = 0; dueMs = 10 * 60_000;
  } else if (rating === 'ok') {
    ease = clamp(ease - 0.15, 1.3, 3);
    interval = prev.intervalDays < 1 ? 0.5 : round1(Math.max(1, prev.intervalDays * 1.2));
    dueMs = interval * DAY;
  } else {
    streak += 1; ease = clamp(ease + 0.05, 1.3, 3);
    interval = streak === 1 ? 2 : streak === 2 ? 6 : round1(Math.max(prev.intervalDays + 1, prev.intervalDays * ease));
    dueMs = interval * DAY;
  }
  return {
    v: 1, rating, streak, ease: round2(ease), intervalDays: interval,
    dueAt: new Date(now.getTime() + dueMs).toISOString(), reviews: prev.reviews + 1,
    history: [...prev.history, { r: rating, at: now.toISOString() }].slice(-HISTORY),
  };
}

export function cardRating(card: Pick<FlashcardCard, 'progress'>): FlashcardRatingFilter {
  return readSchedule(card.progress)?.rating ?? 'unrated';
}

/** Mastered: rated Good at least twice in a row. */
export function isMastered(schedule: FlashcardSchedule | null) {
  return !!schedule && schedule.rating === 'good' && schedule.streak >= 2;
}

export function isDue(schedule: FlashcardSchedule | null, now = new Date()) {
  return !schedule || Date.parse(schedule.dueAt) <= now.getTime();
}

const WEIGHT: Record<FlashcardRating, number> = { bad: 3, ok: 2, good: 1 };

/**
 * Higher means study sooner. Due cards come first, weakest rating and most overdue on top,
 * then new cards, then cards that aren't due yet (soonest first). A shaky history adds weight.
 */
export function reviewPriority(schedule: FlashcardSchedule | null, now = new Date()) {
  if (!schedule) return 60;
  const misses = schedule.history.length ? schedule.history.filter(h => h.r !== 'good').length / schedule.history.length : 0;
  const days = (now.getTime() - Date.parse(schedule.dueAt)) / DAY;
  if (days >= 0) return 100 + WEIGHT[schedule.rating] * 20 + Math.min(30, (days / Math.max(schedule.intervalDays, 1)) * 10) + misses * 10;
  return 40 + WEIGHT[schedule.rating] * 4 + misses * 5 - Math.min(39, -days);
}

export interface StudyOptions {
  ratings?: readonly FlashcardRatingFilter[];
  sort?: FlashcardSort;
  now?: Date;
  random?: () => number;
}

export function buildStudyQueue<T extends Pick<FlashcardCard, 'progress' | 'createdAt' | 'orderIndex'>>(cards: readonly T[], options: StudyOptions = {}): T[] {
  const now = options.now ?? new Date();
  const random = options.random ?? Math.random;
  const allowed = options.ratings && options.ratings.length ? new Set(options.ratings) : null;
  const picked = allowed ? cards.filter(card => allowed.has(cardRating(card))) : [...cards];
  const created = (card: T) => Date.parse(card.createdAt) || 0;
  switch (options.sort ?? 'smart') {
    case 'random': return shuffle(picked, random);
    case 'newest': return picked.sort((a, b) => created(b) - created(a) || b.orderIndex - a.orderIndex);
    case 'oldest': return picked.sort((a, b) => created(a) - created(b) || a.orderIndex - b.orderIndex);
    default: {
      const scored = picked.map(card => ({ card, score: reviewPriority(readSchedule(card.progress), now) + random() * 0.5 }));
      return scored.sort((a, b) => b.score - a.score).map(entry => entry.card);
    }
  }
}

/** How many cards later a card comes back in the same session (null: it's done for now). */
export function requeueGap(rating: FlashcardRating): number | null {
  return rating === 'bad' ? 3 : rating === 'ok' ? 7 : null;
}

export interface DeckReviewSummary { total: number; unrated: number; bad: number; ok: number; good: number; reviewed: number; mastered: number; due: number }

export function summarizeReview(cards: readonly Pick<FlashcardCard, 'progress'>[], now = new Date()): DeckReviewSummary {
  const summary: DeckReviewSummary = { total: cards.length, unrated: 0, bad: 0, ok: 0, good: 0, reviewed: 0, mastered: 0, due: 0 };
  for (const card of cards) {
    const schedule = readSchedule(card.progress);
    if (!schedule) { summary.unrated += 1; summary.due += 1; continue; }
    summary[schedule.rating] += 1;
    summary.reviewed += 1;
    if (isMastered(schedule)) summary.mastered += 1;
    if (isDue(schedule, now)) summary.due += 1;
  }
  return summary;
}

/** Local copy of progress after a rating, so screens update before (or without) the network. */
export function progressAfterRating(progress: FlashcardCardProgress | undefined, rating: FlashcardRating, now = new Date()): FlashcardCardProgress {
  const schedule = nextSchedule(readSchedule(progress), rating, now);
  return {
    status: rating === 'good' ? 'correct' : 'incorrect',
    attemptCount: (progress?.attemptCount ?? 0) + 1,
    correctCount: (progress?.correctCount ?? 0) + (rating === 'good' ? 1 : 0),
    lastAnswer: JSON.stringify(schedule),
    lastReviewedAt: now.toISOString(),
  };
}

export type TypedAnswerVerdict = 'match' | 'close' | 'miss';

/** Compares a typed answer with the card's answer by words, ignoring case, punctuation and filler words. */
export function compareTypedAnswer(typed: string, answer: string): { score: number; verdict: TypedAnswerVerdict; suggested: FlashcardRating } {
  const a = normalize(typed), b = normalize(answer);
  if (!a.length) return { score: 0, verdict: 'miss', suggested: 'bad' };
  if (a.join(' ') === b.join(' ')) return { score: 1, verdict: 'match', suggested: 'good' };
  const want = new Set(b), got = new Set(a);
  let hits = 0;
  for (const word of want) if (got.has(word) || [...got].some(g => g.length > 3 && word.length > 3 && (g.startsWith(word.slice(0, 4)) || word.startsWith(g.slice(0, 4))))) hits += 1;
  const recall = want.size ? hits / want.size : 0;
  const precision = got.size ? [...got].filter(g => want.has(g)).length / got.size : 0;
  const score = round2(want.size <= 3 ? recall : recall * 0.75 + precision * 0.25);
  const verdict: TypedAnswerVerdict = score >= 0.85 ? 'match' : score >= 0.45 ? 'close' : 'miss';
  return { score, verdict, suggested: verdict === 'match' ? 'good' : verdict === 'close' ? 'ok' : 'bad' };
}

const FILLER = new Set(['a', 'an', 'the', 'is', 'are', 'of', 'to', 'and', 'it', 'in', 'on', 'for', 'by', 'that', 'this']);
function normalize(text: string) {
  return text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+#.\s-]/g, ' ').replace(/(\w)[.-](?=\s|$)/g, '$1')
    .split(/\s+/).filter(word => word && !FILLER.has(word));
}
function shuffle<T>(items: T[], random: () => number) {
  for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
  return items;
}
function clamp(n: number, lo: number, hi: number) { return Math.min(hi, Math.max(lo, n)); }
function round1(n: number) { return Math.round(n * 10) / 10; }
function round2(n: number) { return Math.round(n * 100) / 100; }
