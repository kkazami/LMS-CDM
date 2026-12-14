"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, ChevronLeft, History, Plus, Square, Trash2, X, Sparkles } from "lucide-react";
import { companionInfo, PERSONAS, pick } from "@lms/companions";
import {
  ASSISTANT_MESSAGE_LIMIT,
  type AssistantAction,
  type AssistantConversationSummary,
  type AssistantMessageDTO,
  type AssistantSource,
  type AssistantStreamEvent,
} from "@lms/types";
import CompanionSprite, { type SpriteReaction } from "./CompanionSprite";
import { useCompanion } from "./CompanionProvider";
import { actionHref } from "./actions";
import Markdown from "./Markdown";
import { appConfirm } from "@/components/common/AppDialogs";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: AssistantSource[];
  actions?: AssistantAction[];
  error?: string;
  streaming?: boolean;
}

const SOURCE_LABEL: Record<AssistantSource, string> = {
  deadlines: "your deadlines",
  grades: "your grades",
  announcements: "announcements",
  codelab: "CodeLab progress",
  level: "your level",
  help: "LMS help guides",
  classes: "your classes",
  to_grade: "submissions to grade",
  at_risk: "class performance",
};

const PROMPTS = {
  STUDENT: [
    "What's due this week?",
    "How am I doing in my classes?",
    "Help me plan my study week",
    "How do I unlock the next companion?",
  ],
  INSTRUCTOR: [
    "What do I need to grade?",
    "Which students might need help?",
    "Draft a reminder for an upcoming deadline",
    "Give me 5 quiz questions on loops in Python",
  ],
} as const;

function useCompactPanel() {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return compact;
}

function toChat(m: AssistantMessageDTO): ChatMessage {
  return { id: m.id, role: m.role, content: m.content, sources: m.meta?.sources, actions: m.meta?.actions };
}

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function AssistantPanel() {
  const ctx = useCompanion();
  const router = useRouter();
  const reduced = useReducedMotion();
  const compact = useCompactPanel();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [view, setView] = useState<"chat" | "history">("chat");
  const [history, setHistory] = useState<AssistantConversationSummary[] | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [reaction, setReaction] = useState<SpriteReaction | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const [greeting, setGreeting] = useState("");

  const open = !!ctx?.assistantOpen;
  const id = ctx?.companionId ?? "pompom";
  const info = companionInfo(id);
  const role = ctx?.state?.role ?? "STUDENT";
  const setBusy = ctx?.setBusy;

  useEffect(() => { setGreeting(pick(PERSONAS[id].greetings)); }, [id]);

  // Focus management + Escape.
  useEffect(() => {
    if (!open) return;
    restoreFocus.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => { clearTimeout(t); restoreFocus.current?.focus?.(); };
  }, [open]);

  // Lock page scroll for the phone sheet.
  useEffect(() => {
    if (!open || !compact) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open, compact]);

  const scrollToEnd = useCallback((smooth = true) => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduced ? "smooth" : "auto" });
  }, [reduced]);

  useEffect(() => { scrollToEnd(); }, [messages, scrollToEnd]);

  const loadHistory = useCallback(async () => {
    setHistoryError(false);
    try {
      const res = await fetch("/api/assistant/conversations", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const body = await res.json() as { conversations: AssistantConversationSummary[] };
      setHistory(body.conversations);
    } catch { setHistoryError(true); }
  }, []);

  const openConversation = async (cid: string) => {
    abortRef.current?.abort();
    setView("chat");
    setConversationId(cid);
    setMessages([]);
    try {
      const res = await fetch(`/api/assistant/conversations/${encodeURIComponent(cid)}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const body = await res.json() as { messages: AssistantMessageDTO[] };
      setMessages(body.messages.map(toChat));
      requestAnimationFrame(() => scrollToEnd(false));
    } catch {
      setMessages([{ id: "load-error", role: "assistant", content: "", error: "I couldn't open that chat. Try again." }]);
    }
  };

  const deleteConversation = async (cid: string) => {
    setHistory((h) => h?.filter((c) => c.id !== cid) ?? h);
    if (cid === conversationId) newChat();
    await fetch(`/api/assistant/conversations/${encodeURIComponent(cid)}`, { method: "DELETE" }).catch(() => {});
  };

  const clearAll = async () => {
    if (!(await appConfirm({ title: 'Delete all chats?', message: "This can't be undone.", confirmLabel: 'Delete all', destructive: true }))) return;
    setHistory([]);
    newChat();
    await fetch("/api/assistant/conversations", { method: "DELETE" }).catch(() => {});
  };

  function newChat() {
    abortRef.current?.abort();
    setConversationId(null);
    setMessages([]);
    setView("chat");
    setInput("");
    window.setTimeout(() => inputRef.current?.focus(), 30);
  }

  const send = useCallback(async (raw: string) => {
    const text = raw.trim().slice(0, ASSISTANT_MESSAGE_LIMIT);
    if (!text || streaming) return;
    const replyId = `a-${Date.now()}`;
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content: text }, { id: replyId, role: "assistant", content: "", streaming: true }]);
    setInput("");
    setStreaming(true);
    setBusy?.("thinking");
    const controller = new AbortController();
    abortRef.current = controller;
    const patch = (fn: (m: ChatMessage) => ChatMessage) => setMessages((all) => all.map((m) => (m.id === replyId ? fn(m) : m)));
    let talking = false;

    const handle = (event: AssistantStreamEvent) => {
      switch (event.type) {
        case "start": setConversationId(event.conversationId); break;
        case "sources": patch((m) => ({ ...m, sources: event.sources })); break;
        case "delta":
          if (!talking) { talking = true; setBusy?.("talking"); }
          patch((m) => ({ ...m, content: m.content + event.text }));
          break;
        case "actions": patch((m) => ({ ...m, actions: event.actions })); break;
        case "error": patch((m) => ({ ...m, error: event.message })); break;
        case "done": patch((m) => ({ ...m, streaming: false, id: event.messageId || m.id })); setHistory(null); break;
      }
    };

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ message: text, conversationId: conversationId ?? undefined, companionId: id }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => null) as { error?: { message?: string } } | null;
        const message = res.status === 429
          ? "You're sending messages quickly. Take a breath and try again in a minute."
          : body?.error?.message ?? "I couldn't answer just now. Please try again.";
        patch((m) => ({ ...m, streaming: false, error: message }));
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let cut: number;
        while ((cut = buffer.indexOf("\n\n")) >= 0) {
          const chunk = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          for (const line of chunk.split("\n")) {
            if (!line.startsWith("data:")) continue;
            try { handle(JSON.parse(line.slice(5).trim()) as AssistantStreamEvent); } catch { /* skip a bad frame */ }
          }
        }
      }
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") patch((m) => ({ ...m, error: "Connection lost. Check your internet and try again." }));
    } finally {
      patch((m) => ({ ...m, streaming: false }));
      setStreaming(false);
      abortRef.current = null;
      setBusy?.("idle");
      setReaction({ id: "hop", nonce: Date.now() });
    }
  }, [conversationId, id, setBusy, streaming]);

  // Prompt queued from the dock or a nudge.
  useEffect(() => {
    if (!open || !ctx?.pendingPrompt) return;
    const prompt = ctx.takePendingPrompt();
    if (prompt) void send(prompt);
  }, [open, ctx, send]);

  const stop = () => abortRef.current?.abort();

  const runAction = (action: AssistantAction) => {
    if (!ctx) return;
    const href = actionHref(action, ctx.institute);
    if (href) {
      router.push(href);
      if (compact) ctx.closeAssistant();
    } else {
      ctx.setPickerOpen(true);
    }
  };

  const close = () => {
    abortRef.current?.abort();
    ctx?.closeAssistant();
  };

  if (!ctx) return null;
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const status = streaming ? (lastAssistant?.content ? "talking" : "thinking") : "idle";

  return (
    <AnimatePresence>
      {open ? (
        <>
          {compact ? (
            <motion.div key="scrim" className="fixed inset-0 z-[99] bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} aria-hidden />
          ) : null}
          <motion.div
            key="panel"
            ref={panelRef}
            role="dialog"
            aria-modal={compact}
            aria-label={`Chat with ${info.name}`}
            data-native-chrome
            data-companion-panel
            onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}
            initial={reduced ? { opacity: 0 } : compact ? { y: "100%" } : { opacity: 0, y: 16, scale: 0.98 }}
            animate={reduced ? { opacity: 1 } : compact ? { y: 0 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : compact ? { y: "100%" } : { opacity: 0, y: 12, scale: 0.98 }}
            transition={compact ? { type: "spring", stiffness: 380, damping: 36 } : { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            className={compact
              ? "fixed inset-x-0 bottom-0 z-[100] flex h-[92dvh] flex-col overflow-hidden rounded-t-[28px] bg-[#F7F7F9] dark:bg-[#151826] shadow-2xl pb-[env(safe-area-inset-bottom)] print:hidden"
              : "fixed bottom-5 right-5 z-[100] flex h-[min(640px,calc(100dvh-104px))] w-[400px] flex-col overflow-hidden rounded-[26px] bg-[#F7F7F9] dark:bg-[#151826] shadow-[0_24px_64px_-12px_rgba(15,23,42,0.35)] ring-1 ring-black/5 dark:ring-white/10 print:hidden"}
          >
            {compact ? <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-white/20" aria-hidden /> : null}

            {/* Header */}
            <div className="flex shrink-0 items-center gap-2 px-3 pt-2 pb-2">
              {view === "history" ? (
                <button type="button" onClick={() => setView("chat")} className="grid h-9 w-9 place-items-center rounded-full text-slate-600 dark:text-[#B7BDCC] hover:bg-black/5 dark:hover:bg-white/10" aria-label="Back to chat">
                  <ChevronLeft className="h-5 w-5" />
                </button>
              ) : (
                <button type="button" onClick={() => ctx.setPickerOpen(true)} className="-my-1 shrink-0 rounded-full" aria-label={`${info.name}. Change companion`}>
                  <CompanionSprite id={id} size={44} mode={status} reaction={reaction} />
                </button>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-slate-900 dark:text-[#F0F2F8]">{view === "history" ? "Chats" : info.name}</p>
                {view === "chat" ? (
                  <p className="truncate text-xs text-slate-500 dark:text-[#8E95A8]" aria-live="polite">
                    {status === "thinking" ? "Looking through your LMS…" : status === "talking" ? "Typing…" : role === "STUDENT" ? "Your ICS study companion" : "Your ICS teaching companion"}
                  </p>
                ) : null}
              </div>
              {view === "chat" ? (
                <>
                  <button type="button" onClick={() => { setView("history"); if (!history) void loadHistory(); }} className="grid h-9 w-9 place-items-center rounded-full text-slate-600 dark:text-[#B7BDCC] hover:bg-black/5 dark:hover:bg-white/10" aria-label="Chat history" title="Chat history">
                    <History className="h-[18px] w-[18px]" />
                  </button>
                  <button type="button" onClick={newChat} disabled={!messages.length} className="grid h-9 w-9 place-items-center rounded-full text-slate-600 dark:text-[#B7BDCC] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40" aria-label="New chat" title="New chat">
                    <Plus className="h-5 w-5" />
                  </button>
                </>
              ) : history?.length ? (
                <button type="button" onClick={clearAll} className="rounded-full px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10">Clear all</button>
              ) : null}
              <button type="button" onClick={close} className="grid h-9 w-9 place-items-center rounded-full text-slate-600 dark:text-[#B7BDCC] hover:bg-black/5 dark:hover:bg-white/10" aria-label="Close chat">
                <X className="h-5 w-5" />
              </button>
            </div>

            {view === "history" ? (
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
                {history === null && !historyError ? (
                  <div className="space-y-2 p-1" aria-busy>{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-2xl bg-white dark:bg-white/5" />)}</div>
                ) : historyError ? (
                  <div className="p-6 text-center text-sm text-slate-500">Couldn't load your chats. <button type="button" className="font-semibold text-[var(--institute-ink,#B84400)]" onClick={() => void loadHistory()}>Retry</button></div>
                ) : !history?.length ? (
                  <p className="p-8 text-center text-sm text-slate-500 dark:text-[#8E95A8]">No saved chats yet. Your chats sync between the app and the website.</p>
                ) : (
                  <ul className="overflow-hidden rounded-2xl bg-white dark:bg-[#1E2233] divide-y divide-slate-100 dark:divide-white/5">
                    {history.map((c) => (
                      <li key={c.id} className="group flex items-center">
                        <button type="button" onClick={() => void openConversation(c.id)} className="min-w-0 flex-1 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/5">
                          <span className="flex items-baseline gap-2">
                            <span className="truncate text-sm font-medium text-slate-900 dark:text-[#F0F2F8]">{c.title}</span>
                            <span className="ml-auto shrink-0 text-xs text-slate-400">{relativeTime(c.updatedAt)}</span>
                          </span>
                          {c.preview ? <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-[#8E95A8]">{c.preview}</span> : null}
                        </button>
                        <button type="button" onClick={() => void deleteConversation(c.id)} className="mr-2 grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100" aria-label={`Delete “${c.title}”`}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <>
                <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3" aria-live="polite" aria-relevant="additions text">
                  {messages.length === 0 ? (
                    <div className="flex min-h-full flex-col justify-end gap-4 pb-1 pt-6">
                      <div className="flex flex-col items-center text-center">
                        <CompanionSprite id={id} size={96} mode="idle" reaction={reaction} />
                        <p className="mt-2 text-base font-semibold text-slate-900 dark:text-[#F0F2F8]">{greeting || `Hi, I'm ${info.name}!`}</p>
                        <p className="mt-1 max-w-[280px] text-sm text-slate-500 dark:text-[#8E95A8]">
                          {role === "STUDENT"
                            ? "I can see your deadlines, grades, CodeLab progress and level, and I'll help you learn — not do it for you."
                            : "I can see your classes, what needs grading and who might need help, and I can draft announcements and quizzes."}
                        </p>
                      </div>
                      <div className="grid gap-2">
                        {PROMPTS[role].map((p) => (
                          <button key={p} type="button" onClick={() => void send(p)} className="flex items-center gap-2 rounded-2xl bg-white dark:bg-[#1E2233] px-4 py-3 text-left text-sm text-slate-800 dark:text-[#E6E9F2] ring-1 ring-black/[0.04] dark:ring-white/5 transition hover:ring-[var(--institute-accent,#FF7517)]/40 active:scale-[0.99]">
                            <Sparkles className="h-4 w-4 shrink-0 text-[var(--institute-accent,#FF7517)]" aria-hidden />
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-2">
                      {messages.map((m) => (
                        <motion.div key={m.id} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}
                          className={m.role === "user" ? "flex justify-end" : "flex flex-col items-start gap-1.5"}>
                          {m.role === "user" ? (
                            <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-[var(--institute-accent,#FF7517)] px-3.5 py-2 text-sm leading-relaxed text-white">{m.content}</div>
                          ) : (
                            <>
                              {m.content || m.error ? (
                                <div className="max-w-[92%] rounded-[20px] rounded-bl-md bg-white dark:bg-[#1E2233] px-3.5 py-2.5 text-sm leading-relaxed text-slate-700 dark:text-[#D5D9E4] ring-1 ring-black/[0.04] dark:ring-white/5">
                                  {m.content ? <Markdown text={m.content} /> : null}
                                  {m.streaming && m.content ? <span className="ml-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 animate-pulse rounded-sm bg-slate-400" aria-hidden /> : null}
                                  {m.error ? (
                                    <p className={`${m.content ? "mt-2" : ""} text-rose-600 dark:text-rose-400`}>{m.error}</p>
                                  ) : null}
                                </div>
                              ) : (
                                <div className="flex items-center gap-1 rounded-[20px] rounded-bl-md bg-white dark:bg-[#1E2233] px-4 py-3 ring-1 ring-black/[0.04] dark:ring-white/5" aria-label="Thinking">
                                  {[0, 1, 2].map((i) => (
                                    <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-slate-400" animate={reduced ? undefined : { y: [0, -3, 0], opacity: [0.5, 1, 0.5] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
                                  ))}
                                </div>
                              )}
                              {m.sources?.length && !m.streaming ? (
                                <p className="px-1 text-[11px] text-slate-400 dark:text-[#7A8196]">Based on {m.sources.map((s) => SOURCE_LABEL[s]).join(", ")}</p>
                              ) : null}
                              {m.actions?.length && !m.streaming ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {m.actions.map((a, i) => (
                                    <button key={i} type="button" onClick={() => runAction(a)} className="rounded-full bg-white dark:bg-[#1E2233] px-3 py-1.5 text-xs font-semibold text-[var(--institute-ink,#B84400)] dark:text-[var(--institute-accent,#FF7517)] ring-1 ring-[var(--institute-accent,#FF7517)]/30 transition hover:bg-[var(--institute-accent,#FF7517)]/10 active:scale-[0.97]">
                                      {a.label}
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                            </>
                          )}
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Composer */}
                <form
                  className="shrink-0 px-3 pb-3 pt-1"
                  onSubmit={(e) => { e.preventDefault(); void send(input); }}
                >
                  <div className="flex items-end gap-2 rounded-[22px] bg-white dark:bg-[#1E2233] p-1.5 pl-4 ring-1 ring-black/[0.06] dark:ring-white/10 focus-within:ring-[var(--institute-accent,#FF7517)]/50">
                    <label htmlFor="companion-input" className="sr-only">Message {info.name}</label>
                    <textarea
                      id="companion-input"
                      ref={inputRef}
                      rows={1}
                      value={input}
                      maxLength={ASSISTANT_MESSAGE_LIMIT}
                      onChange={(e) => {
                        setInput(e.target.value);
                        e.target.style.height = "auto";
                        e.target.style.height = `${Math.min(120, e.target.scrollHeight)}px`;
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(input); }
                      }}
                      placeholder={`Ask ${info.name} anything…`}
                      style={{ outline: "none" }}
                      className="max-h-[120px] min-h-[36px] flex-1 resize-none bg-transparent py-2 text-[15px] leading-5 text-slate-900 dark:text-[#F0F2F8] placeholder:text-slate-400 outline-none"
                    />
                    {streaming ? (
                      <button type="button" onClick={stop} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900" aria-label="Stop generating">
                        <Square className="h-3.5 w-3.5 fill-current" />
                      </button>
                    ) : (
                      <button type="submit" disabled={!input.trim()} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--institute-accent,#FF7517)] text-white transition disabled:opacity-35 active:scale-95" aria-label="Send">
                        <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.5} />
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 text-center text-[11px] text-slate-400 dark:text-[#6F7689]">
                    {input.length > ASSISTANT_MESSAGE_LIMIT - 200 ? `${ASSISTANT_MESSAGE_LIMIT - input.length} characters left` : `${info.name} can make mistakes. Check important info in your classes.`}
                  </p>
                </form>
              </>
            )}
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
