"use client";

import { useEffect, useRef, useState, useCallback, type RefObject } from "react";
import {
  AlertCircle,
  ArrowUp,
  Check,
  Copy,
  RefreshCw,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react";
import type { ChatMessage } from "@/lib/chatbot-context";
import type { InstituteTheme } from "@/lib/theme";
import type { IteCompanionVariant, ResolvedBubblePosition } from "@/lib/ite-chatbot-drag";
import {
  computeChatPanelAnchor,
  getFacultyGreetingName,
  getRetryRemainingSeconds,
  getStudentFirstName,
  ITE_CHAT_SUGGESTIONS,
  ITE_FACULTY_CHAT_SUGGESTIONS,
  parseSafeMarkdownBlocks,
  type ChatPanelAnchorStyle,
  type InlineToken,
  type IteChatErrorState,
} from "@/lib/ite-chat-panel";
import IteLazyOwl from "@/components/institute/ite/IteLazyOwl";
import IteFacultyCompanion from "@/components/institute/ite/IteFacultyCompanion";
import styles from "./IteChatPanel.module.css";

interface IteChatPanelProps {
  theme: InstituteTheme;
  messages: ChatMessage[];
  input: string;
  onInputChange: (value: string) => void;
  isTyping: boolean;
  errorState: IteChatErrorState | null;
  onSend: (text: string) => void;
  onRetry: () => void;
  onClose: () => void;
  bubblePos: ResolvedBubblePosition | null;
  userName?: string;
  variant?: IteCompanionVariant;
  panelRef: RefObject<HTMLDivElement | null>;
}

function formatMessageTime(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function renderInlineTokens(tokens: InlineToken[], keyPrefix: string) {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (token.type === "bold") {
      return (
        <strong key={key} className="font-semibold text-slate-900 dark:text-white">
          {token.value}
        </strong>
      );
    }
    if (token.type === "code") {
      return (
        <code
          key={key}
          className="rounded bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[12px] text-slate-800 dark:text-blue-200"
        >
          {token.value}
        </code>
      );
    }
    if (token.type === "link") {
      return (
        <a
          key={key}
          href={token.href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium underline decoration-blue-500/60 underline-offset-2 text-blue-700 hover:text-blue-800 dark:text-blue-300 dark:hover:text-blue-200 break-all"
        >
          {token.label}
        </a>
      );
    }
    return (
      <span key={key} className="whitespace-pre-wrap">
        {token.value}
      </span>
    );
  });
}

function SafeReplyContent({ text }: { text: string }) {
  const blocks = parseSafeMarkdownBlocks(text);
  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200 break-words">
      {blocks.map((block, idx) => {
        if (block.type === "ul") {
          return (
            <ul key={idx} className="list-disc pl-5 space-y-1">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInlineTokens(item, `ul-${idx}-${itemIdx}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={idx} className="list-decimal pl-5 space-y-1">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInlineTokens(item, `ol-${idx}-${itemIdx}`)}</li>
              ))}
            </ol>
          );
        }
        return <p key={idx}>{renderInlineTokens(block.tokens, `p-${idx}`)}</p>;
      })}
    </div>
  );
}

export default function IteChatPanel({
  theme,
  messages,
  input,
  onInputChange,
  isTyping,
  errorState,
  onSend,
  onRetry,
  onClose,
  bubblePos,
  userName,
  variant = "student-owl",
  panelRef,
}: IteChatPanelProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [anchor, setAnchor] = useState<ChatPanelAnchorStyle | null>(null);
  const [mobileMaxHeight, setMobileMaxHeight] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState(() =>
    getRetryRemainingSeconds(errorState?.retryAvailableAt)
  );

  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isNearBottomRef = useRef(true);

  // Sync desktop anchor & mobile bottom-sheet viewport height (including virtual keyboard resize)
  useEffect(() => {
    const syncLayout = () => {
      const vw = window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const mobile = vw < 640;
      setIsMobile(mobile);
      if (mobile) {
        setMobileMaxHeight(Math.max(280, Math.min(Math.round(vh * 0.85), Math.round(vh - 16))));
      } else {
        setMobileMaxHeight(null);
        setAnchor(computeChatPanelAnchor(bubblePos, vw, window.innerHeight, 64));
      }
    };

    syncLayout();
    window.addEventListener("resize", syncLayout);
    window.visualViewport?.addEventListener("resize", syncLayout);

    return () => {
      window.removeEventListener("resize", syncLayout);
      window.visualViewport?.removeEventListener("resize", syncLayout);
    };
  }, [bubblePos]);

  // Focus textarea when panel opens
  useEffect(() => {
    const timer = window.setTimeout(() => textareaRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, []);

  // Countdown timer for 429 rate-limit retry cooldown
  useEffect(() => {
    const remaining = getRetryRemainingSeconds(errorState?.retryAvailableAt);
    setRetryCountdown(remaining);
    if (remaining <= 0) return;

    const interval = window.setInterval(() => {
      const next = getRetryRemainingSeconds(errorState?.retryAvailableAt);
      setRetryCountdown(next);
      if (next <= 0) {
        window.clearInterval(interval);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [errorState?.retryAvailableAt]);

  // Auto-grow textarea up to 4 lines (~96px)
  const syncTextareaHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(96, el.scrollHeight)}px`;
  }, []);

  useEffect(() => {
    syncTextareaHeight();
  }, [input, syncTextareaHeight]);

  // Smart auto-scroll: follow newest messages unless the student scrolled up
  const handleListScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom <= 56;
  }, []);

  useEffect(() => {
    if (!isNearBottomRef.current) return;
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, isTyping, errorState]);

  const handleCopy = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1600);
    } catch {
      // Clipboard unavailable
    }
  }, []);

  const handleSubmit = useCallback(() => {
    if (!input.trim() || isTyping) return;
    isNearBottomRef.current = true;
    onSend(input);
  }, [input, isTyping, onSend]);

  const isFaculty = variant === "faculty";
  const assistantTitle = isFaculty ? "ITE Faculty Assistant" : "ITE Study Owl";
  const assistantSubtitle = isFaculty ? "Your ITE teaching assistant" : "Your ITE study assistant";
  const welcomeDescription = isFaculty
    ? "Ask me about pending submissions, students needing attention, your courses, or drafting announcements."
    : "Ask me about your deadlines, grades, courses, or study planning.";
  const suggestions = isFaculty ? ITE_FACULTY_CHAT_SUGGESTIONS : ITE_CHAT_SUGGESTIONS;

  const conversationMessages = messages.filter((m) => m.id !== "welcome");
  const showWelcome = conversationMessages.length === 0 && !isTyping && !errorState;
  const greetingName = isFaculty
    ? getFacultyGreetingName(userName)
    : getStudentFirstName(userName);

  const panelStyle = isMobile
    ? mobileMaxHeight
      ? { maxHeight: `${mobileMaxHeight}px` }
      : undefined
    : anchor
      ? {
          left: `${anchor.left}px`,
          top: `${anchor.top}px`,
          width: `${anchor.width}px`,
          maxHeight: `${anchor.maxHeight}px`,
          transformOrigin: anchor.transformOrigin,
        }
      : {
          width: "400px",
          maxHeight: "min(78dvh, 640px)",
          right: "24px",
          bottom: "96px",
          transformOrigin: "bottom right",
        };

  return (
    <>
      {/* Subtle scrim on mobile bottom sheet */}
      {isMobile && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-[69] bg-slate-950/30"
        />
      )}

      <div
        id="chatbot-panel"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${assistantTitle} chat`}
        style={panelStyle}
        className={
          isMobile
            ? `fixed inset-x-0 bottom-0 z-[70] flex h-[85dvh] flex-col overflow-hidden rounded-t-[24px] bg-slate-50 dark:bg-[#131722] border-t border-slate-200/80 dark:border-white/10 shadow-2xl ${styles.panelMobile}`
            : `fixed z-[70] flex h-[min(78dvh,640px)] flex-col overflow-hidden rounded-[22px] bg-slate-50 dark:bg-[#131722] border border-slate-200/80 dark:border-white/10 shadow-[0_24px_60px_-14px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_64px_-12px_rgba(2,6,23,0.72)] ${styles.panelDesktop}`
        }
      >
        {/* Mobile bottom-sheet drag-handle look */}
        {isMobile && (
          <div className="flex justify-center pt-2 pb-1 shrink-0" aria-hidden="true">
            <span className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-white/20" />
          </div>
        )}

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-[#1A1F2E] border-b border-slate-200/80 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-10 w-10 shrink-0">
              {isFaculty ? (
                <IteFacultyCompanion isThinking={isTyping} />
              ) : (
                <IteLazyOwl isThinking={isTyping} />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">
                {assistantTitle}
              </h3>
              <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                {isTyping ? "Thinking…" : assistantSubtitle}
              </p>
            </div>
          </div>

          <button
            id="chatbot-close"
            type="button"
            onClick={onClose}
            aria-label={`Close ${assistantTitle} chat`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        {/* Messages / Welcome area */}
        <div
          ref={listRef}
          onScroll={handleListScroll}
          aria-live="polite"
          aria-relevant="additions text"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
        >
          {showWelcome ? (
            <div className="flex min-h-full flex-col justify-end gap-5 pt-4 pb-1">
              <div className="flex flex-col items-center text-center">
                <div className="h-20 w-20">
                  {isFaculty ? <IteFacultyCompanion /> : <IteLazyOwl />}
                </div>
                <p className="mt-2.5 text-base font-semibold text-slate-900 dark:text-white">
                  {greetingName ? `Hi ${greetingName}!` : "Hi there!"}
                </p>
                <p className="mt-1 max-w-[290px] text-sm text-slate-600 dark:text-slate-400">
                  {welcomeDescription}
                </p>
              </div>

              <div className="grid gap-2">
                {suggestions.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      isNearBottomRef.current = true;
                      onSend(prompt);
                    }}
                    className="flex items-center gap-2.5 rounded-2xl bg-white dark:bg-[#1D2232] px-3.5 py-2.5 text-left text-sm text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-white/10 shadow-2xs hover:border-blue-500/50 dark:hover:border-blue-400/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <Sparkles
                      className="h-4 w-4 shrink-0"
                      style={{ color: theme.colors.primary }}
                      aria-hidden="true"
                    />
                    <span>{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {conversationMessages.map((msg, idx) => {
                const isUser = msg.role === "user";
                const prev = idx > 0 ? conversationMessages[idx - 1] : null;
                const isFirstInBotGroup = !isUser && (!prev || prev.role !== "bot");
                const timeLabel = formatMessageTime(msg.timestamp);

                if (isUser) {
                  return (
                    <div key={msg.id} className={`flex flex-col items-end gap-1 ${styles.messageEnter}`}>
                      <div
                        className="max-w-[84%] rounded-[20px] rounded-br-md px-3.5 py-2.5 text-sm leading-relaxed text-white whitespace-pre-wrap break-words shadow-xs"
                        style={{ backgroundColor: theme.colors.primary }}
                      >
                        {msg.text}
                      </div>
                      {timeLabel && (
                        <span className="px-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {timeLabel}
                        </span>
                      )}
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className={`flex items-start gap-2 ${styles.messageEnter}`}>
                    <div className="h-7 w-7 shrink-0 mt-0.5">
                      {isFirstInBotGroup ? (
                        isFaculty ? (
                          <IteFacultyCompanion still />
                        ) : (
                          <IteLazyOwl still />
                        )
                      ) : null}
                    </div>
                    <div className="min-w-0 max-w-[85%] flex flex-col items-start gap-1">
                      <div className="rounded-[20px] rounded-tl-md bg-white dark:bg-[#1D2232] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 shadow-2xs">
                        <SafeReplyContent text={msg.text} />
                      </div>
                      <div className="flex items-center gap-2 px-1">
                        {timeLabel && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {timeLabel}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.text)}
                          aria-label={copiedId === msg.id ? "Copied reply" : "Copy reply"}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Typing indicator */}
              {isTyping && (
                <div className={`flex items-start gap-2 ${styles.messageEnter}`}>
                  <div className="h-7 w-7 shrink-0 mt-0.5">
                    {isFaculty ? <IteFacultyCompanion still /> : <IteLazyOwl still />}
                  </div>
                  <div
                    aria-label={`${assistantTitle} is thinking`}
                    className="flex items-center gap-1.5 rounded-[20px] rounded-tl-md bg-white dark:bg-[#1D2232] border border-slate-200/80 dark:border-white/10 px-4 py-3 shadow-2xs"
                  >
                    <span className={`h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400 ${styles.typingDot}`} />
                    <span className={`h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400 ${styles.typingDot}`} />
                    <span className={`h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400 ${styles.typingDot}`} />
                  </div>
                </div>
              )}

              {/* Friendly error banner (rate limit 429, offline, or server error) with non-duplicating Retry */}
              {errorState && !isTyping && (
                <div
                  role="alert"
                  className={`rounded-2xl border px-3.5 py-3 text-sm ${
                    errorState.kind === "rate_limit"
                      ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200"
                      : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
                  } ${styles.messageEnter}`}
                >
                  <div className="flex items-start gap-2.5">
                    {errorState.kind === "offline" ? (
                      <WifiOff className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="leading-snug">{errorState.message}</p>
                      <button
                        type="button"
                        onClick={onRetry}
                        disabled={retryCountdown > 0 || isTyping}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-[#1A1F2E] px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white border border-slate-300/80 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {retryCountdown > 0 ? `Retry in ${retryCountdown}s` : "Retry"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Multi-line Composer */}
        <div className="shrink-0 bg-white dark:bg-[#1A1F2E] border-t border-slate-200/80 dark:border-white/10 px-3 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom,0px))]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit();
            }}
          >
            <div className="flex items-end gap-2 rounded-[20px] bg-slate-100/80 dark:bg-[#131722] border border-slate-200/90 dark:border-white/10 p-1.5 pl-3.5 focus-within:border-blue-500/70 focus-within:ring-2 focus-within:ring-blue-500/20">
              <label htmlFor="chatbot-input" className="sr-only">
                Message {assistantTitle}
              </label>
              <textarea
                id="chatbot-input"
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => onInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder={`Ask ${assistantTitle}…`}
                disabled={isTyping}
                className="min-h-[36px] max-h-[96px] flex-1 resize-none bg-transparent py-2 text-sm leading-5 text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 outline-none disabled:opacity-60"
              />
              <button
                id="chatbot-send"
                type="submit"
                disabled={!input.trim() || isTyping}
                aria-label="Send message"
                style={{ backgroundColor: theme.colors.primary }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-opacity hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1"
              >
                <ArrowUp className="h-4.5 w-4.5" strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>
          </form>
          <p className="mt-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
            {assistantTitle} can make mistakes. Check important details in your classes.
          </p>
        </div>
      </div>
    </>
  );
}
