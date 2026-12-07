"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { MessageCircle, Sparkles, EyeOff, X } from "lucide-react";
import { PERSONAS, SLEEP_AFTER_MS, companionInfo, dragTilt, nextReaction, pick, REACTIONS, type ReactionId } from "@lms/companions";
import type { CompanionNudge } from "@lms/types";
import CompanionSprite, { type SpriteMode, type SpriteReaction } from "./CompanionSprite";
import { useCompanion } from "./CompanionProvider";
import { actionHref } from "./actions";

type Side = "left" | "right";
interface Spot { side: Side; ratio: number }

const MARGIN = 14;
const TAP_SLOP = 6;
const LONG_PRESS_MS = 550;
const DEFAULT_SPOT: Spot = { side: "right", ratio: 0.82 };

function useCompact() {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return compact;
}

function notesBand(userId: string): { side: Side; y: number } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(`cdm:notes-dock:v1:${userId}`) ?? "null");
    if (saved && (saved.side === "left" || saved.side === "right") && Number.isFinite(saved.ratio)) return { side: saved.side, y: saved.ratio * window.innerHeight };
  } catch { /* no notes position */ }
  return { side: "right", y: window.innerHeight * 0.5 };
}

export default function CompanionDock() {
  const ctx = useCompanion();
  const router = useRouter();
  const reduced = useReducedMotion();
  const compact = useCompact();
  const size = compact ? 64 : 76;

  const [spot, setSpot] = useState<Spot>(DEFAULT_SPOT);
  const [ready, setReady] = useState(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const [mode, setMode] = useState<SpriteMode>("idle");
  const [tilt, setTilt] = useState(0);
  const [reaction, setReaction] = useState<SpriteReaction | null>(null);
  const lastReaction = useRef<ReactionId | null>(null);
  const [bubble, setBubble] = useState<{ text: string; nudge?: CompanionNudge } | null>(null);
  const [menu, setMenu] = useState(false);
  const bubbleTimer = useRef<number | null>(null);
  const drag = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number; moved: boolean; t: number; lx: number; long: number | null } | null>(null);
  const lastActivity = useRef(Date.now());
  const storageKey = ctx ? `cdm:companion:v1:${ctx.userId}` : "";
  const id = ctx?.companionId ?? "pompom";
  const info = companionInfo(id);

  const bounds = useCallback(() => {
    const top = compact ? 72 : 84;
    const bottom = compact ? 92 : 20;
    return { minY: top, maxY: Math.max(top, window.innerHeight - size - bottom) };
  }, [compact, size]);

  const place = useCallback((next: Spot, animated: boolean) => {
    const { minY, maxY } = bounds();
    let py = Math.min(maxY, Math.max(minY, next.ratio * window.innerHeight - size / 2));
    // Stay clear of the Notes tab on the same edge.
    const notes = ctx ? notesBand(ctx.userId) : null;
    if (notes && notes.side === next.side && Math.abs(py + size / 2 - notes.y) < size / 2 + 72) {
      const above = notes.y - 72 - size, below = notes.y + 72;
      py = above >= minY && (py + size / 2 < notes.y || below > maxY) ? above : Math.min(maxY, below);
    }
    const px = next.side === "left" ? MARGIN : window.innerWidth - size - MARGIN;
    if (animated && !reduced) {
      void animate(x, px, { type: "spring", stiffness: 420, damping: 30 });
      void animate(y, py, { type: "spring", stiffness: 420, damping: 30 });
    } else {
      x.set(px);
      y.set(py);
    }
  }, [bounds, ctx, reduced, size, x, y]);

  // Restore position.
  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Spot | null;
      if (saved && (saved.side === "left" || saved.side === "right") && Number.isFinite(saved.ratio)) setSpot(saved);
    } catch { /* default spot */ }
    setReady(true);
  }, [storageKey]);
  useEffect(() => { if (ready) place(spot, false); }, [ready, spot, place]);
  useEffect(() => {
    const onResize = () => place(spot, false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [place, spot]);

  const say = useCallback((text: string, nudge?: CompanionNudge, ms = 4200) => {
    setBubble({ text, nudge });
    if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
    bubbleTimer.current = window.setTimeout(() => setBubble(null), ms);
  }, []);

  const play = useCallback((rid?: ReactionId) => {
    const next = rid ? REACTIONS[rid] : nextReaction(id, lastReaction.current);
    lastReaction.current = next.id;
    setReaction({ id: next.id, nonce: Date.now() });
    return next;
  }, [id]);

  // Greeting once per day, then LMS nudges once per session each.
  useEffect(() => {
    if (!ctx?.state || ctx.state.hidden || ctx.assistantOpen) return;
    const timer = window.setTimeout(() => {
      const today = new Date().toDateString();
      const greetKey = `cdm:companion-greeted:${ctx.userId}`;
      let seen: string[] = [];
      try { seen = JSON.parse(sessionStorage.getItem("cdm:companion-nudges") ?? "[]"); } catch { seen = []; }
      const nudge = ctx.state?.nudges.find((n) => !seen.includes(n.id));
      if (localStorage.getItem(greetKey) !== today) {
        localStorage.setItem(greetKey, today);
        play("wave");
        say(pick(PERSONAS[id].greetings), undefined, 4800);
      } else if (nudge) {
        sessionStorage.setItem("cdm:companion-nudges", JSON.stringify([...seen, nudge.id]));
        play("surprise");
        say(nudge.text, nudge, 9000);
      }
    }, 2200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx?.state?.nudges, ctx?.state?.hidden]);

  // Doze off when the page is quiet.
  useEffect(() => {
    const wake = () => {
      lastActivity.current = Date.now();
      setMode((m) => (m === "sleep" ? "idle" : m));
    };
    const events = ["pointermove", "keydown", "scroll", "pointerdown"] as const;
    events.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivity.current > SLEEP_AFTER_MS && !document.hidden) setMode((m) => (m === "idle" ? "sleep" : m));
    }, 5000);
    return () => { events.forEach((e) => window.removeEventListener(e, wake)); clearInterval(timer); };
  }, []);

  useEffect(() => () => { if (bubbleTimer.current) clearTimeout(bubbleTimer.current); }, []);

  if (!ctx || !ctx.state || ctx.assistantOpen) return null;

  const tucked = ctx.state.hidden;

  const onTap = () => {
    if (tucked) { void ctx.setHidden(false); play("hop"); return; }
    const r = play();
    if (r.say) say(pick(PERSONAS[id].pokes));
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    // Long-press opens the menu on touch; mice use right-click.
    const long = e.pointerType === "mouse" ? null : window.setTimeout(() => {
      if (drag.current && !drag.current.moved) { drag.current = null; setMenu(true); setBubble(null); }
    }, LONG_PRESS_MS);
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: x.get(), oy: y.get(), moved: false, t: performance.now(), lx: e.clientX, long };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
    if (!d.moved) {
      d.moved = true;
      if (d.long) clearTimeout(d.long);
      setMode("drag");
      setBubble(null);
      setMenu(false);
    }
    const { minY, maxY } = bounds();
    x.set(Math.min(window.innerWidth - size - 4, Math.max(4, d.ox + dx)));
    y.set(Math.min(maxY + 40, Math.max(minY - 40, d.oy + dy)));
    const now = performance.now();
    const vx = ((e.clientX - d.lx) / Math.max(1, now - d.t)) * 1000;
    d.t = now; d.lx = e.clientX;
    setTilt(dragTilt(vx));
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (d.long) clearTimeout(d.long);
    drag.current = null;
    if (!d.moved) { onTap(); return; }
    const centerX = x.get() + size / 2;
    const next: Spot = { side: centerX < window.innerWidth / 2 ? "left" : "right", ratio: (y.get() + size / 2) / window.innerHeight };
    setTilt(0);
    setMode("idle");
    setSpot(next);
    place(next, true);
    play("drop");
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* session only */ }
  };

  const move = (dy: number, side?: Side) => {
    const next: Spot = { side: side ?? spot.side, ratio: Math.min(0.95, Math.max(0.08, spot.ratio + dy / window.innerHeight)) };
    setSpot(next);
    place(next, true);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* session only */ }
  };

  const runAction = (nudge: CompanionNudge) => {
    if (!nudge.action) return;
    setBubble(null);
    const href = actionHref(nudge.action, ctx.institute);
    if (href) router.push(href);
    else ctx.setPickerOpen(true);
  };

  const bubbleSide = spot.side === "right" ? "right-full mr-2" : "left-full ml-2";

  return (
    <motion.div
      data-native-chrome
      data-companion-dock
      className="fixed left-0 top-0 z-[65] print:hidden"
      style={{ x, y, width: size, height: size, opacity: ready ? 1 : 0 }}
    >
      <AnimatePresence>
        {bubble && !tucked ? (
          <motion.div
            key="bubble"
            role="status"
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
            className={`absolute bottom-[70%] ${bubbleSide} w-max max-w-[min(260px,calc(100vw-120px))] rounded-2xl bg-white dark:bg-[#22263A] px-3.5 py-2.5 text-sm leading-snug text-slate-800 dark:text-[#E6E9F2] shadow-lg ring-1 ring-black/5 dark:ring-white/10`}
          >
            <p>{bubble.text}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {bubble.nudge?.action ? (
                <button type="button" onClick={() => runAction(bubble.nudge!)} className="rounded-full bg-[var(--institute-accent,#FF7517)] px-3 py-1 text-xs font-semibold text-white">
                  {bubble.nudge.action.label}
                </button>
              ) : null}
              <button type="button" onClick={() => { setBubble(null); ctx.openAssistant(); }} className="rounded-full bg-slate-100 dark:bg-white/10 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-[#E6E9F2]">
                Ask {info.name}
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {menu ? (
          <motion.div
            key="menu"
            role="menu"
            aria-label={`${info.name} menu`}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: reduced ? 0 : 0.14 }}
            className={`absolute bottom-[60%] ${bubbleSide} w-52 overflow-hidden rounded-2xl bg-white dark:bg-[#22263A] py-1 shadow-xl ring-1 ring-black/5 dark:ring-white/10`}
            onKeyDown={(e) => { if (e.key === "Escape") setMenu(false); }}
          >
            {[
              { icon: MessageCircle, label: `Chat with ${info.name}`, run: () => ctx.openAssistant() },
              { icon: Sparkles, label: "Change companion", run: () => ctx.setPickerOpen(true) },
              { icon: EyeOff, label: "Tuck away", run: () => void ctx.setHidden(true) },
            ].map((item) => (
              <button key={item.label} type="button" role="menuitem" autoFocus={item.label.startsWith("Chat")}
                onClick={() => { setMenu(false); item.run(); }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-slate-800 dark:text-[#E6E9F2] hover:bg-slate-50 dark:hover:bg-white/5 focus-visible:bg-slate-50 dark:focus-visible:bg-white/5 outline-none">
                <item.icon className="h-4 w-4 text-slate-500" aria-hidden />
                {item.label}
              </button>
            ))}
            <button type="button" onClick={() => setMenu(false)} className="sr-only">Close menu</button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {bubble && !tucked ? (
        <button type="button" aria-label="Dismiss" onClick={() => setBubble(null)}
          className={`absolute -top-2 ${spot.side === "right" ? "-left-1" : "-right-1"} hidden`}>
          <X className="h-3 w-3" />
        </button>
      ) : null}

      <motion.button
        type="button"
        aria-label={tucked
          ? `Bring back ${info.name}`
          : `${info.name}, your companion. Press Enter to chat, Space to play, arrow keys to move. Right-click for more.`}
        aria-haspopup="menu"
        aria-expanded={menu}
        className="relative h-full w-full cursor-grab touch-none select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--institute-accent,#FF7517)] focus-visible:ring-offset-2 active:cursor-grabbing"
        animate={{ x: tucked ? (spot.side === "right" ? size * 0.55 : -size * 0.55) : 0, opacity: tucked ? 0.85 : 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 26 }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; setMode("idle"); setTilt(0); place(spot, true); }}
        onDoubleClick={() => { if (!tucked) ctx.openAssistant(); }}
        onContextMenu={(e) => { e.preventDefault(); setBubble(null); setMenu(true); }}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); if (tucked) void ctx.setHidden(false); else ctx.openAssistant(); }
          else if (e.key === " ") { e.preventDefault(); onTap(); }
          else if (e.key === "ArrowUp") { e.preventDefault(); move(-32); }
          else if (e.key === "ArrowDown") { e.preventDefault(); move(32); }
          else if (e.key === "ArrowLeft") { e.preventDefault(); move(0, "left"); }
          else if (e.key === "ArrowRight") { e.preventDefault(); move(0, "right"); }
          else if (e.key === "Escape") { setMenu(false); setBubble(null); }
          else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) { e.preventDefault(); setMenu(true); }
        }}
      >
        <span className="pointer-events-none absolute inset-x-[18%] bottom-[2%] h-[10%] rounded-[50%] bg-black/10 blur-[2px] dark:bg-black/40" aria-hidden />
        <CompanionSprite id={id} size={size} mode={mode} reaction={reaction} tilt={tilt} className="pointer-events-none drop-shadow-sm" />
      </motion.button>
    </motion.div>
  );
}
