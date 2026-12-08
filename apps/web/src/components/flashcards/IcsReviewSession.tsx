"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowLeftRight, Check, ChevronLeft, ChevronRight, Frown, Keyboard, Lightbulb, Meh, RotateCcw, Smile, Sparkles, Trophy, X,
} from "lucide-react";
import type { FlashcardCard } from "@/lib/lms-types";
import {
  FLASHCARD_RATING_LABEL, FLASHCARD_SORT_LABEL, buildStudyQueue, cardRating, compareTypedAnswer, progressAfterRating,
  readSchedule, requeueGap, summarizeReview, type FlashcardRating, type FlashcardRatingFilter, type FlashcardSort,
} from "@lms/types";
import { BADGES_EARNED_EVENT } from "@/lib/gamification/badge-links";
import { panel, primaryButton, secondaryButton } from "./styles";

type Phase = "setup" | "studying" | "summary";
const FILTERS: FlashcardRatingFilter[] = ["bad", "ok", "good", "unrated"];
const SORTS: FlashcardSort[] = ["smart", "random", "newest", "oldest"];
const RATING_UI: Record<FlashcardRating, { label: string; detail: string; key: string; icon: typeof Frown; tone: string; ring: string }> = {
  bad: { label: "Bad", detail: "Didn't know it", key: "1", icon: Frown, tone: "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200", ring: "ring-rose-500" },
  ok: { label: "OK", detail: "Partly / struggled", key: "2", icon: Meh, tone: "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200", ring: "ring-amber-500" },
  good: { label: "Good", detail: "Remembered", key: "3", icon: Smile, tone: "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-200", ring: "ring-emerald-500" },
};
const CHIP_TONE: Record<FlashcardRatingFilter, string> = {
  bad: "bg-rose-500", ok: "bg-amber-500", good: "bg-emerald-500", unrated: "bg-slate-400",
};

interface Props {
  deckId: string;
  deckTitle: string;
  deckColor: string;
  cards: FlashcardCard[];
  /** Keeps the parent's copy of progress current. */
  onCardsChange: (cards: FlashcardCard[]) => void;
  onExit: () => void;
  initialFilter?: FlashcardRatingFilter[];
}

/** ICS flashcards: Bad / OK / Good self-rating, spaced repetition, filters, swap and typing mode. */
export default function IcsReviewSession({ deckId, deckTitle, deckColor, cards, onCardsChange, onExit, initialFilter }: Props) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [filters, setFilters] = useState<FlashcardRatingFilter[]>(initialFilter ?? []);
  const [sort, setSort] = useState<FlashcardSort>("smart");
  const [swap, setSwap] = useState(false);
  const [typing, setTyping] = useState(false);

  const [queue, setQueue] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [typed, setTyped] = useState("");
  const [checked, setChecked] = useState(false);
  const [results, setResults] = useState<{ cardId: string; rating: FlashcardRating }[]>([]);
  const [exitDir, setExitDir] = useState<0 | 1 | -1>(0);
  const [drag, setDrag] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [expEarned, setExpEarned] = useState<number | null>(null);
  const requeues = useRef(new Map<string, number>());
  const pending = useRef<Promise<unknown>>(Promise.resolve());
  const startedAt = useRef(Date.now());
  const busy = useRef(false);
  const pointer = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();

  const byId = useMemo(() => new Map(cards.map(card => [card.id, card])), [cards]);
  const summary = useMemo(() => summarizeReview(cards), [cards]);
  const counts = useMemo(() => {
    const c: Record<FlashcardRatingFilter, number> = { bad: 0, ok: 0, good: 0, unrated: 0 };
    for (const card of cards) c[cardRating(card)] += 1;
    return c;
  }, [cards]);
  const selection = useMemo(() => buildStudyQueue(cards, { ratings: filters, sort }), [cards, filters, sort]);
  const card = phase === "studying" ? byId.get(queue[index]) ?? null : null;
  const front = card ? (swap ? card.back : card.front) : "";
  const back = card ? (swap ? card.front : card.back) : "";
  const verdict = useMemo(() => (checked && card ? compareTypedAnswer(typed, back) : null), [checked, card, typed, back]);
  const threshold = 110;

  const resetCard = useCallback(() => {
    setRevealed(false); setShowHint(false); setTyped(""); setChecked(false); setExitDir(0); setDrag(0); busy.current = false;
  }, []);

  const start = useCallback((list: FlashcardCard[]) => {
    if (!list.length) return;
    requeues.current.clear();
    startedAt.current = Date.now();
    setQueue(list.map(c => c.id)); setIndex(0); setResults([]); setExpEarned(null); setSaveError(null);
    resetCard(); setPhase("studying");
  }, [resetCard]);

  // Focus the answer box for each new card in typing mode.
  useEffect(() => { if (phase === "studying" && typing && !revealed) inputRef.current?.focus(); }, [phase, typing, revealed, index]);

  // Award session EXP once the queue is finished (same rule as the classic mode: at least 3 cards).
  useEffect(() => {
    if (phase !== "summary") return;
    const reviewed = new Set(results.map(r => r.cardId)).size;
    if (reviewed < 3) return;
    let active = true;
    const durationSeconds = Math.max(5, Math.round((Date.now() - startedAt.current) / 1000));
    pending.current.then(() => fetch("/api/flashcards/complete-session", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deckId, cardsReviewed: reviewed, durationSeconds }),
    })).then(r => r.json()).then(data => {
      if (data.success) window.dispatchEvent(new Event(BADGES_EARNED_EVENT));
      if (active && data.grantedExp > 0) setExpEarned(data.grantedExp);
    }).catch(() => {});
    return () => { active = false; };
  }, [phase, results, deckId]);

  const reveal = useCallback(() => {
    if (!card || revealed) return;
    if (typing) setChecked(true);
    setRevealed(true);
  }, [card, revealed, typing]);

  const goTo = useCallback((next: number) => {
    if (busy.current) return;
    if (next < 0) return;
    if (next >= queue.length) { setPhase("summary"); return; }
    setIndex(next); resetCard();
  }, [queue.length, resetCard]);

  const rate = useCallback((rating: FlashcardRating) => {
    if (!card || !revealed || busy.current) return;
    busy.current = true;
    const now = new Date();
    const updated = cards.map(c => (c.id === card.id ? { ...c, progress: progressAfterRating(c.progress, rating, now) } : c));
    onCardsChange(updated);
    setResults(r => [...r, { cardId: card.id, rating }]);
    const key = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `fc-${Date.now()}-${Math.random()}`;
    pending.current = pending.current.then(() => fetch("/api/flashcards/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ cardId: card.id, selfRating: rating === "good" ? "knew_it" : "still_learning", rating }),
      signal: AbortSignal.timeout(10_000),
    }).then(res => { if (!res.ok) throw new Error(String(res.status)); setSaveError(null); })
      .catch(() => setSaveError("A rating didn't save. Check your connection; your next rating will try again.")));

    // Weak cards come back later in this session (at most twice each).
    const gap = requeueGap(rating);
    const times = requeues.current.get(card.id) ?? 0;
    let nextQueue = queue;
    if (gap !== null && times < 2) {
      requeues.current.set(card.id, times + 1);
      const at = Math.min(queue.length, index + 1 + gap);
      nextQueue = [...queue.slice(0, at), card.id, ...queue.slice(at)];
      setQueue(nextQueue);
    }
    const dir = rating === "good" ? 1 : rating === "bad" ? -1 : 0;
    const advance = () => {
      busy.current = false;
      if (index + 1 >= nextQueue.length) { setPhase("summary"); return; }
      setIndex(index + 1); resetCard();
    };
    if (reduced) { advance(); return; }
    setExitDir(dir === 0 ? 1 : (dir as 1 | -1));
    window.setTimeout(advance, 230);
  }, [card, revealed, cards, onCardsChange, queue, index, reduced, resetCard]);

  // Keyboard: Space/Enter flips, 1-3 rate, arrows move, H hint.
  useEffect(() => {
    if (phase !== "studying") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const inField = e.target instanceof HTMLElement && !!e.target.closest("input, textarea, select, [contenteditable]");
      if (inField) return;
      const inButton = e.target instanceof HTMLElement && !!e.target.closest("button, a");
      if ((e.key === " " || e.key === "Enter") && !inButton) { e.preventDefault(); revealed ? setRevealed(false) : reveal(); }
      else if (revealed && (e.key === "1" || e.key === "2" || e.key === "3")) { e.preventDefault(); rate(e.key === "1" ? "bad" : e.key === "2" ? "ok" : "good"); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); goTo(index - 1); }
      else if (e.key === "ArrowRight" && !revealed) { e.preventDefault(); goTo(index + 1); }
      else if (e.key.toLowerCase() === "h" && !revealed) setShowHint(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, revealed, reveal, rate, goTo, index]);

  // Pointer swipe once the answer shows: right = Good, left = Bad. A short press flips the card.
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || busy.current) return;
    if ((e.target as HTMLElement).closest("button, input, a")) return;
    pointer.current = { id: e.pointerId, x: e.clientX, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId || !revealed) return;
    const dx = e.clientX - p.x;
    if (!p.moved && Math.abs(dx) > 8) {
      p.moved = true;
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    }
    if (p.moved) setDrag(dx);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const p = pointer.current;
    pointer.current = null;
    if (!p || p.id !== e.pointerId) return;
    if (!p.moved) { revealed ? setRevealed(false) : reveal(); return; }
    const dx = e.clientX - p.x;
    if (dx > threshold) rate("good");
    else if (dx < -threshold) rate("bad");
    else setDrag(0);
  };
  const onPointerCancel = () => { pointer.current = null; setDrag(0); };

  // ── Setup ────────────────────────────────────────────────────────────────
  if (phase === "setup") {
    const toggle = (f: FlashcardRatingFilter) => setFilters(list => (list.includes(f) ? list.filter(x => x !== f) : [...list, f]));
    return (
      <div className="mx-auto max-w-2xl pb-12 page-enter">
        <button type="button" onClick={onExit} className={`${secondaryButton} mb-6 border-transparent`}><ArrowLeft className="size-4" /> Study modes</button>
        <div className={`${panel} p-5 sm:p-6`}>
          <h2 className="flex items-center gap-2 text-xl font-bold text-primary-theme sm:text-2xl">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: deckColor }} />
            <span className="[overflow-wrap:anywhere]">{deckTitle}</span>
          </h2>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            {[["Reviewed", `${summary.reviewed}/${summary.total}`], ["Mastered", summary.mastered], ["Due now", summary.due]].map(([label, value]) => (
              <div key={label as string} className="rounded-xl bg-canvas px-2 py-3">
                <dt className="text-xs text-secondary-theme">{label}</dt>
                <dd className="mt-1 text-lg font-bold tabular-nums text-primary-theme">{value}</dd>
              </div>
            ))}
          </dl>
          <div aria-hidden="true" className="mt-3 flex h-2 overflow-hidden rounded-full bg-canvas">
            {(["good", "ok", "bad"] as const).map(r => <span key={r} className={CHIP_TONE[r]} style={{ width: `${summary.total ? (summary[r] / summary.total) * 100 : 0}%` }} />)}
          </div>

          <fieldset className="mt-6">
            <legend className="text-sm font-semibold text-primary-theme">Cards to study</legend>
            <p className="text-xs text-secondary-theme">Leave all off to study every card.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {FILTERS.map(f => (
                <button key={f} type="button" aria-pressed={filters.includes(f)} onClick={() => toggle(f)}
                  className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-semibold ${filters.includes(f) ? "border-(--focus-ring) bg-canvas text-primary-theme" : "border-theme text-secondary-theme hover:bg-canvas"}`}>
                  <span aria-hidden="true" className={`size-2 rounded-full ${CHIP_TONE[f]}`} />{FLASHCARD_RATING_LABEL[f]}
                  <span className="tabular-nums text-xs opacity-75">{counts[f]}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-5">
            <legend className="text-sm font-semibold text-primary-theme">Order</legend>
            <div role="radiogroup" className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1 sm:grid-cols-4">
              {SORTS.map(s => (
                <button key={s} type="button" role="radio" aria-checked={sort === s} onClick={() => setSort(s)}
                  className={`min-h-10 cursor-pointer rounded-lg px-2 text-sm font-semibold ${sort === s ? "bg-surface text-primary-theme shadow-sm" : "text-secondary-theme hover:text-primary-theme"}`}>
                  {s === "smart" ? <span className="inline-flex items-center gap-1"><Sparkles className="size-3.5" />Smart</span> : FLASHCARD_SORT_LABEL[s]}
                </button>
              ))}
            </div>
            {sort === "smart" && <p className="mt-2 text-xs text-secondary-theme">Due and weak cards first (Bad, then OK), then new ones. Cards you know well come back later.</p>}
          </fieldset>

          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            <Toggle checked={swap} onChange={setSwap} icon={ArrowLeftRight} label="Swap sides" detail="Show the answer, recall the question" />
            <Toggle checked={typing} onChange={setTyping} icon={Keyboard} label="Type your answer" detail="Write it first, then compare" />
          </div>

          <button type="button" disabled={!selection.length} onClick={() => start(selection)} className={`${primaryButton} mt-6 w-full`}>
            {selection.length ? `Start ${selection.length} card${selection.length === 1 ? "" : "s"}` : "No cards match these filters"}
          </button>
        </div>
      </div>
    );
  }

  // ── Summary ──────────────────────────────────────────────────────────────
  if (phase === "summary") {
    const latest = new Map(results.map(r => [r.cardId, r.rating] as const));
    const tally = { bad: 0, ok: 0, good: 0 };
    for (const r of latest.values()) tally[r] += 1;
    const weak = cards.filter(c => { const r = latest.get(c.id); return r === "bad" || r === "ok"; });
    return (
      <div className="mx-auto max-w-lg pb-12 page-enter">
        <div className={`${panel} overflow-hidden`}>
          <div className="border-b border-theme bg-canvas px-5 py-6 text-center">
            <Trophy aria-hidden="true" className="mx-auto mb-3 size-7 text-primary-theme" />
            <h2 className="text-2xl font-bold text-primary-theme">Session complete</h2>
            <p className="mt-1 text-sm text-secondary-theme">{latest.size} card{latest.size === 1 ? "" : "s"} reviewed · {summary.mastered} of {summary.total} mastered in this deck</p>
            {expEarned ? <p className="mt-3 inline-flex rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">+{expEarned} EXP</p> : null}
          </div>
          <dl className="grid grid-cols-3 gap-3 p-5 text-center">
            {(["bad", "ok", "good"] as const).map(r => (
              <div key={r} className={`rounded-xl border px-2 py-3 ${RATING_UI[r].tone}`}>
                <dt className="text-xs font-semibold">{RATING_UI[r].label}</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">{tally[r]}</dd>
              </div>
            ))}
          </dl>
          {saveError && <p role="alert" className="mx-5 mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{saveError}</p>}
          <div className="flex flex-col gap-2 px-5 pb-5">
            {weak.length > 0 && <button type="button" className={primaryButton} onClick={() => start(buildStudyQueue(weak, { sort: "smart" }))}><RotateCcw className="size-4" /> Review {weak.length} Bad &amp; OK card{weak.length === 1 ? "" : "s"}</button>}
            <button type="button" className={weak.length ? secondaryButton : primaryButton} onClick={() => setPhase("setup")}>Study again</button>
            <button type="button" className={secondaryButton} onClick={onExit}>Done</button>
          </div>
        </div>
      </div>
    );
  }

  // ── Studying ─────────────────────────────────────────────────────────────
  if (!card) return null;
  const schedule = readSchedule(card.progress);
  const lastRating = schedule?.rating;
  const k = Math.min(1, Math.abs(drag) / threshold);
  const flyX = exitDir ? exitDir * 900 : drag;
  const transform = `translateX(${flyX}px) rotate(${(flyX / 900) * 14}deg)`;
  const suggested = verdict?.suggested;

  return (
    <div className="mx-auto max-w-3xl pb-10">
      <div className="mb-4 flex items-center gap-3">
        <button type="button" onClick={() => setPhase("setup")} aria-label="End session" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-secondary-theme hover:bg-canvas hover:text-primary-theme"><X className="size-5" /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-primary-theme">{deckTitle}</p>
          <p className="text-xs text-secondary-theme" aria-live="polite">Card {index + 1} of {queue.length}{lastRating ? ` · last rated ${FLASHCARD_RATING_LABEL[lastRating]}` : " · new"}</p>
        </div>
        {!swap && !!card.hint && !revealed && (
          <button type="button" onClick={() => setShowHint(v => !v)} aria-expanded={showHint} className={`${secondaryButton} min-h-10 px-3`}><Lightbulb className="size-4" /> Hint</button>
        )}
      </div>
      <div role="progressbar" aria-label="Session progress" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={index} className="mb-5 h-1.5 overflow-hidden rounded-full bg-canvas">
        <div className="h-full rounded-full bg-(--action-bg) transition-[width] duration-300" style={{ width: `${(index / queue.length) * 100}%` }} />
      </div>

      <div className="relative [perspective:1400px]">
        <div
          key={card.id + index}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
          className={`relative min-h-[300px] touch-pan-y select-none sm:min-h-[340px] ${drag === 0 || exitDir ? "transition-transform duration-200 ease-out" : ""} ${reduced ? "" : "animate-[fcIn_.22s_ease-out]"}`}
          style={{ transform, opacity: exitDir ? 0 : 1, transition: exitDir ? "transform .23s ease-in, opacity .23s ease-in" : undefined }}
        >
          <div className={`relative h-full min-h-[inherit] [transform-style:preserve-3d] ${reduced ? "" : "transition-transform duration-500 [transition-timing-function:cubic-bezier(.4,.2,.2,1)]"}`} style={{ transform: revealed ? "rotateY(180deg)" : "none" }}>
            <Face side="QUESTION" hidden={revealed} onFlip={reveal} flipLabel={typing ? "Check answer" : "Show answer"}>
              <p className="whitespace-pre-wrap text-xl font-medium leading-relaxed text-primary-theme [overflow-wrap:anywhere] sm:text-2xl">{front}</p>
              {showHint && !swap && card.hint && <p className="mt-5 rounded-xl bg-canvas px-3 py-2 text-sm text-secondary-theme">Hint · {card.hint}</p>}
            </Face>
            <Face side="ANSWER" back hidden={!revealed} onFlip={() => setRevealed(false)} flipLabel="Show question">
              <p className="mb-4 border-b border-theme pb-4 text-sm text-secondary-theme [overflow-wrap:anywhere]">{front}</p>
              <p className="whitespace-pre-wrap text-xl font-medium leading-relaxed text-primary-theme [overflow-wrap:anywhere] sm:text-2xl">{back}</p>
              {checked && (
                <div className={`mt-5 rounded-xl border px-3 py-2 text-sm ${verdict?.verdict === "match" ? RATING_UI.good.tone : verdict?.verdict === "close" ? RATING_UI.ok.tone : RATING_UI.bad.tone}`}>
                  <p className="font-semibold">{verdict?.verdict === "match" ? "Matches the answer" : verdict?.verdict === "close" ? "Close — compare the details" : typed.trim() ? "Not quite" : "No answer typed"}</p>
                  {typed.trim() && <p className="mt-1 [overflow-wrap:anywhere]">You wrote: {typed}</p>}
                </div>
              )}
            </Face>
          </div>
          {/* Live swipe preview */}
          {revealed && drag !== 0 && (
            <>
              <div aria-hidden="true" className={`pointer-events-none absolute inset-0 rounded-2xl ${drag > 0 ? "bg-emerald-500" : "bg-rose-500"}`} style={{ opacity: k * 0.16 }} />
              <div aria-hidden="true" className={`pointer-events-none absolute top-6 flex items-center gap-1.5 rounded-xl border-[2.5px] bg-surface/95 px-3 py-1.5 text-lg font-extrabold tracking-widest ${drag > 0 ? "left-6 -rotate-12 border-emerald-600 text-emerald-700 dark:text-emerald-300" : "right-6 rotate-12 border-rose-600 text-rose-700 dark:text-rose-300"}`}
                style={{ opacity: k, transform: `scale(${k >= 1 ? 1.08 : 0.85 + k * 0.15})` }}>
                {drag > 0 ? <><Check className="size-5" />GOOD</> : <><X className="size-5" />BAD</>}
              </div>
            </>
          )}
        </div>
      </div>

      {typing && !revealed && (
        <form className="mt-4 flex gap-2" onSubmit={e => { e.preventDefault(); reveal(); }}>
          <label htmlFor="fc-typed" className="sr-only">Your answer</label>
          <input id="fc-typed" ref={inputRef} value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" placeholder="Type your answer…"
            className="min-h-11 flex-1 rounded-xl border border-theme bg-surface px-3 text-base text-primary-theme sm:text-sm" />
          <button type="submit" className={primaryButton}>Check</button>
        </form>
      )}

      <p aria-live="polite" className="mt-4 text-center text-xs text-secondary-theme">
        {revealed ? "How well did you know it? Swipe right for Good, left for Bad, or press 1 · 2 · 3." : typing ? "Type what you remember, then check." : "Recall the answer, then flip the card (Space)."}
      </p>

      <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
        {(["bad", "ok", "good"] as const).map(r => {
          const ui = RATING_UI[r];
          const lean = (r === "good" && drag > 0) || (r === "bad" && drag < 0) ? 1 + k * 0.05 : 1;
          return (
            <button key={r} type="button" disabled={!revealed} onClick={() => rate(r)} aria-keyshortcuts={ui.key}
              className={`flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 transition-transform disabled:cursor-not-allowed disabled:opacity-40 ${ui.tone} ${suggested === r ? `ring-2 ring-offset-2 ring-offset-(--surface) ${ui.ring}` : ""}`}
              style={{ transform: `scale(${lean})` }}>
              <ui.icon aria-hidden="true" className="size-5" />
              <span className="text-sm font-bold">{ui.label}{suggested === r ? " · suggested" : ""}</span>
              <span className="hidden text-xs opacity-80 sm:block">{ui.detail}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0} className={secondaryButton}><ChevronLeft className="size-4" /> Previous</button>
        {saveError && <p role="alert" className="text-center text-xs text-rose-700 dark:text-rose-300">{saveError}</p>}
        <button type="button" onClick={() => goTo(index + 1)} disabled={revealed} title={revealed ? "Rate this card first" : undefined} className={secondaryButton}>
          {revealed ? "Rate to continue" : index + 1 >= queue.length ? "Finish" : "Skip"} <ChevronRight className="size-4" />
        </button>
      </div>
      <style>{`@keyframes fcIn{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}`}</style>
    </div>
  );
}

function Face({ side, back, hidden, onFlip, flipLabel, children }: { side: string; back?: boolean; hidden: boolean; onFlip: () => void; flipLabel: string; children: React.ReactNode }) {
  return (
    <section aria-hidden={hidden} aria-label={side.toLowerCase()} inert={hidden || undefined}
      className={`absolute inset-0 flex flex-col rounded-2xl border border-theme bg-surface p-5 shadow-sm [backface-visibility:hidden] sm:p-7 ${back ? "[transform:rotateY(180deg)]" : ""}`}>
      <p className="text-xs font-semibold tracking-widest text-secondary-theme">{side}</p>
      <div className="flex flex-1 flex-col justify-center overflow-y-auto py-4">{children}</div>
      <button type="button" onClick={onFlip} className="mx-auto inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-theme px-4 text-sm font-semibold text-primary-theme hover:bg-canvas">
        <RotateCcw aria-hidden="true" className="size-4" />{flipLabel}
      </button>
    </section>
  );
}

function Toggle({ checked, onChange, icon: Icon, label, detail }: { checked: boolean; onChange: (v: boolean) => void; icon: typeof Keyboard; label: string; detail: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-left ${checked ? "border-(--focus-ring) bg-canvas" : "border-theme hover:bg-canvas"}`}>
      <Icon aria-hidden="true" className="size-5 shrink-0 text-secondary-theme" />
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-primary-theme">{label}</span><span className="block text-xs text-secondary-theme">{detail}</span></span>
      <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${checked ? "bg-(--action-bg)" : "bg-slate-300 dark:bg-slate-600"}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${checked ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}
