"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { MessageCircle, X, Send, Bot, User } from "lucide-react";
import { useChatbot } from "@/lib/chatbot-context";
import type { InstituteTheme } from "@/lib/theme";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import IteLazyOwl from "@/components/institute/ite/IteLazyOwl";
import IteFacultyCompanion from "@/components/institute/ite/IteFacultyCompanion";
import IteChatPanel from "@/components/institute/ite/IteChatPanel";
import {
  buildIteChatError,
  planIteChatSend,
  type IteChatErrorState,
} from "@/lib/ite-chat-panel";
import {
  clampBubblePosition,
  hasExceededDragThreshold,
  readStoredChatbotPosition,
  resolveStoredPosition,
  snapBubbleToEdge,
  writeStoredChatbotPosition,
  type ChatbotDraggableConfig,
  type ResolvedBubblePosition,
  type StoredChatbotPosition,
  type ViewportMetrics,
} from "@/lib/ite-chatbot-drag";

interface ChatbotWidgetProps {
  theme: InstituteTheme;
  draggableConfig?: ChatbotDraggableConfig;
}

function getViewportMetrics(): ViewportMetrics {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isDesktop = width >= 1024;
  const bubbleSize = width >= 640 ? 64 : 56;
  return { width, height, bubbleSize, isDesktop };
}

export default function ChatbotWidget({ theme, draggableConfig }: ChatbotWidgetProps) {
  const { messages, addMessage, isOpen, setIsOpen } = useChatbot();
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  // Opt-in drag & ITE panel state (only active when draggableConfig is provided, i.e., ITE students)
  const [dragPos, setDragPos] = useState<ResolvedBubblePosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [owlWakeNonce, setOwlWakeNonce] = useState(0);
  const [iteError, setIteError] = useState<IteChatErrorState | null>(null);
  const iteSendingRef = useRef(false);
  const storedPosRef = useRef<StoredChatbotPosition | null>(null);
  const suppressClickRef = useRef(false);
  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const storageKey = draggableConfig?.storageKey;
  const avoidRightTab = draggableConfig?.avoidRightTab !== false;

  // Hydrate stored drag position and watch viewport resize + reduced motion (effect-only, no SSR mismatch)
  useEffect(() => {
    if (!storageKey) {
      setDragPos(null);
      return;
    }

    const stored = readStoredChatbotPosition(storageKey);
    storedPosRef.current = stored;
    setDragPos(resolveStoredPosition(stored, getViewportMetrics(), avoidRightTab));

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const onMotionChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    mq.addEventListener?.("change", onMotionChange);

    const onResize = () => {
      setDragPos(resolveStoredPosition(storedPosRef.current, getViewportMetrics(), avoidRightTab));
    };
    window.addEventListener("resize", onResize);

    return () => {
      mq.removeEventListener?.("change", onMotionChange);
      window.removeEventListener("resize", onResize);
    };
  }, [storageKey, avoidRightTab]);

  const handleBubblePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!storageKey) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      setOwlWakeNonce((n) => n + 1);
      const rect = e.currentTarget.getBoundingClientRect();
      dragSessionRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: rect.left,
        originY: rect.top,
        curX: rect.left,
        curY: rect.top,
        moved: false,
      };
    },
    [storageKey]
  );

  const handleBubblePointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const session = dragSessionRef.current;
      if (!session || session.pointerId !== e.pointerId) return;

      if (!session.moved) {
        if (!hasExceededDragThreshold(session.startX, session.startY, e.clientX, e.clientY)) {
          return;
        }
        session.moved = true;
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if capture is unsupported
        }
      }

      const metrics = getViewportMetrics();
      const clamped = clampBubblePosition(
        session.originX + (e.clientX - session.startX),
        session.originY + (e.clientY - session.startY),
        metrics
      );
      session.curX = clamped.x;
      session.curY = clamped.y;

      setDragPos((prev) => ({
        side: prev?.side ?? "right",
        yRatio: prev?.yRatio ?? 1,
        x: clamped.x,
        y: clamped.y,
      }));
    },
    []
  );

  const finishDragSession = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const session = dragSessionRef.current;
      if (!session || session.pointerId !== e.pointerId) return;
      dragSessionRef.current = null;

      if (!session.moved) return;

      setIsDragging(false);
      suppressClickRef.current = true;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      const snapped = snapBubbleToEdge(
        session.curX,
        session.curY,
        getViewportMetrics(),
        avoidRightTab
      );
      storedPosRef.current = { side: snapped.side, yRatio: snapped.yRatio };
      setDragPos(snapped);
      if (storageKey) {
        writeStoredChatbotPosition(storageKey, {
          side: snapped.side,
          yRatio: snapped.yRatio,
        });
      }
    },
    [avoidRightTab, storageKey]
  );

  const handleDraggableBubbleClick = useCallback(() => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setIsOpen(true);
  }, [setIsOpen]);

  // ITE-student-only send flow (lives in ChatbotWidget so closing IteChatPanel mid-reply preserves state)
  const sendIteMessage = useCallback(
    async (rawText: string, isRetry: boolean = false) => {
      const plan = planIteChatSend({
        rawText,
        isInFlight: iteSendingRef.current || isTyping,
        isRetry,
        messages,
      });
      if (!plan.allowed) return;

      iteSendingRef.current = true;
      setIteError(null);
      if (plan.shouldAppendUserMessage) {
        addMessage("user", plan.text);
        setInput("");
      }
      setIsTyping(true);

      try {
        const res = await fetch("/api/chatbot/message", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: plan.text,
            history: plan.apiHistory,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok && data.reply) {
          addMessage("bot", data.reply);
        } else {
          setIteError(
            buildIteChatError({
              status: res.status,
              serverMessage: data.reply || data.error || null,
              retryPrompt: plan.text,
              retryAfterHeader: res.headers.get("retry-after"),
            })
          );
        }
      } catch {
        const isOffline =
          typeof navigator !== "undefined" && navigator.onLine === false;
        setIteError(
          buildIteChatError({
            retryPrompt: plan.text,
            isOffline,
          })
        );
      } finally {
        iteSendingRef.current = false;
        setIsTyping(false);
      }
    },
    [addMessage, isTyping, messages]
  );

  const handleIteRetry = useCallback(() => {
    if (!iteError) return;
    void sendIteMessage(iteError.retryPrompt, true);
  }, [iteError, sendIteMessage]);

  // Dialog behaviour: Esc closes, Tab stays inside the panel. The input is focused by the
  // effect below, so the hook does not move focus itself.
  useDialogA11y(isOpen, () => setIsOpen(false), panelRef, { autoFocus: false });

  // The bubble unmounts while the panel is open, so return focus to it after closing.
  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      requestAnimationFrame(() => bubbleRef.current?.focus());
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isTyping) return;

    // Add user message
    addMessage("user", text);
    setInput("");
    setIsTyping(true);

    try {
      const res = await fetch("/api/chatbot/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: messages
            .filter((m) => m.id !== "welcome")
            .map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.reply) {
        addMessage("bot", data.reply);
      } else if (res.status === 429) {
        // Expected rate limit: quiet debug log, no console.error
        console.log("[Chatbot] Rate limit reached (429):", data.reply || "Too Many Requests");
        addMessage("bot", data.reply || "The assistant is busy, try again in a moment.");
      } else {
        const fallbackMsg =
          data.reply ||
          data.error ||
          "Sorry, I ran into an issue connecting to the assistant. Please try again.";
        console.error("Chatbot response error:", res.status, fallbackMsg);
        addMessage("bot", fallbackMsg);
      }
    } catch (err: any) {
      const is429 = err?.status === 429 || err?.message?.includes("429");
      if (is429) {
        console.log("[Chatbot] Rate limit reached (429):", err?.message);
        addMessage("bot", "The assistant is busy, try again in a moment.");
      } else {
        console.error("Chatbot request error:", err);
        addMessage(
          "bot",
          "Connection issue: unable to reach the CdM Assistant service. Please check your internet connection."
        );
      }
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {/* ── Floating chat bubble ── */}
      {!isOpen && !draggableConfig && (
        <button
          id="chatbot-bubble"
          ref={bubbleRef}
          onClick={() => setIsOpen(true)}
          className="fixed bottom-[calc(68px+env(safe-area-inset-bottom,0px))] right-4 lg:bottom-6 lg:right-6 z-[60] flex items-center justify-center h-12 w-12 sm:h-14 sm:w-14 rounded-full shadow-lg transition-all duration-300 hover:scale-110 hover:shadow-xl cursor-pointer touch-manipulation active:scale-95"
          style={{ backgroundColor: theme.colors.primary }}
          aria-label="Open CdM Assistant"
        >
          <MessageCircle className="h-6 w-6 text-white" />
          {/* Pulse animation */}
          <span
            className="absolute inset-0 rounded-full animate-ping opacity-20"
            style={{ backgroundColor: theme.colors.primary }}
          />
        </button>
      )}
      {!isOpen && draggableConfig && (
        <button
          id="chatbot-bubble"
          ref={bubbleRef}
          type="button"
          onClick={handleDraggableBubbleClick}
          onMouseEnter={() => setOwlWakeNonce((n) => n + 1)}
          onFocus={() => setOwlWakeNonce((n) => n + 1)}
          onPointerDown={handleBubblePointerDown}
          onPointerMove={handleBubblePointerMove}
          onPointerUp={finishDragSession}
          onPointerCancel={finishDragSession}
          className={`fixed z-[60] flex items-center justify-center h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-transparent touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0F1219] ${
            dragPos
              ? ""
              : "bottom-[calc(68px+env(safe-area-inset-bottom,0px))] right-4 lg:bottom-6 lg:right-6"
          } ${
            isDragging
              ? "cursor-grabbing scale-105 transition-none"
              : prefersReducedMotion
                ? "cursor-grab transition-none hover:scale-105 active:scale-95"
                : "cursor-grab transition-[left,top,transform] duration-200 ease-out hover:scale-105 active:scale-95"
          }`}
          style={
            dragPos
              ? {
                  left: `${dragPos.x}px`,
                  top: `${dragPos.y}px`,
                }
              : undefined
          }
          aria-label={
            draggableConfig.variant === "faculty"
              ? "Open ITE Faculty Assistant"
              : "Open CdM Assistant"
          }
        >
          {draggableConfig.variant === "faculty" ? (
            <IteFacultyCompanion
              isDragging={isDragging}
              isThinking={isTyping}
              wakeNonce={owlWakeNonce}
            />
          ) : (
            <IteLazyOwl
              isDragging={isDragging}
              isThinking={isTyping}
              wakeNonce={owlWakeNonce}
            />
          )}
        </button>
      )}

      {/* ── Chat panel ── */}
      {isOpen && draggableConfig && (
        <IteChatPanel
          theme={theme}
          messages={messages}
          input={input}
          onInputChange={setInput}
          isTyping={isTyping}
          errorState={iteError}
          onSend={(text) => void sendIteMessage(text, false)}
          onRetry={handleIteRetry}
          onClose={() => setIsOpen(false)}
          bubblePos={dragPos}
          userName={draggableConfig.userName}
          variant={draggableConfig.variant}
          panelRef={panelRef}
        />
      )}
      {isOpen && !draggableConfig && (
        <div
          id="chatbot-panel"
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="CdM Assistant chat"
          className="fixed inset-x-2 bottom-[calc(68px+env(safe-area-inset-bottom,0px))] sm:inset-auto sm:bottom-6 sm:right-6 z-[70] flex flex-col sm:w-90 h-[65vh] max-h-[calc(100dvh-130px)] sm:h-125 rounded-2xl bg-white dark:bg-[#1A1D27] border border-slate-200 dark:border-white/10 shadow-2xl ring-1 ring-black/5 overflow-hidden"
          style={{
            animation: "chatbot-slide-up 0.3s ease-out",
          }}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-4 py-3 shrink-0"
            style={{ backgroundColor: theme.colors.primary }}
          >
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center h-8 w-8 rounded-full bg-white/20">
                <Bot className="h-4 w-4 text-white" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">CdM Assistant</h3>
                <p className="text-[10px] text-white/70">Always here to help</p>
              </div>
            </div>
            <button
              id="chatbot-close"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-center h-8 w-8 rounded-full text-white/80 hover:bg-white/20 transition-colors cursor-pointer"
              aria-label="Close chat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages area */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-gray-50/50 dark:bg-[#141721]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-end gap-2 ${
                  msg.role === "user" ? "flex-row-reverse" : "flex-row"
                }`}
              >
                {/* Avatar */}
                <div
                  className={`flex items-center justify-center h-7 w-7 rounded-full shrink-0 ${
                    msg.role === "user" ? "bg-gray-200" : ""
                  }`}
                  style={
                    msg.role === "bot"
                      ? { backgroundColor: `${theme.colors.primary}1A` }
                      : undefined
                  }
                >
                  {msg.role === "bot" ? (
                    <Bot
                      className="h-3.5 w-3.5"
                      style={{ color: theme.colors.primary }}
                    />
                  ) : (
                    <User className="h-3.5 w-3.5 text-gray-500" />
                  )}
                </div>

                {/* Bubble */}
                <div
                  className={`max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "text-white rounded-br-sm"
                      : "bg-white dark:bg-[#22263A] text-gray-700 dark:text-[#F0F2F8] rounded-bl-sm shadow-sm border border-gray-100 dark:border-white/5"
                  }`}
                  style={
                    msg.role === "user"
                      ? { backgroundColor: theme.colors.primary }
                      : undefined
                  }
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {/* Typing indicator */}
            {isTyping && (
              <div className="flex items-end gap-2">
                <div
                  className="flex items-center justify-center h-7 w-7 rounded-full shrink-0"
                  style={{ backgroundColor: `${theme.colors.primary}1A` }}
                >
                  <Bot
                    className="h-3.5 w-3.5"
                    style={{ color: theme.colors.primary }}
                  />
                </div>
                <div className="bg-white dark:bg-[#22263A] rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm border border-gray-100 dark:border-white/5">
                  <div className="flex gap-1">
                    <span className="h-2 w-2 rounded-full bg-gray-300 dark:bg-gray-600 animate-bounce" style={{ animationDelay: "0ms" }} />
                    <span className="h-2 w-2 rounded-full bg-gray-300 dark:bg-gray-600 animate-bounce" style={{ animationDelay: "150ms" }} />
                    <span className="h-2 w-2 rounded-full bg-gray-300 dark:bg-gray-600 animate-bounce" style={{ animationDelay: "300ms" }} />
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input area */}
          <div className="shrink-0 border-t border-gray-200 dark:border-white/10 bg-white dark:bg-[#1A1D27] px-3 py-3">
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                id="chatbot-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask me anything..."
                className="flex-1 rounded-full border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-[#141721] text-gray-900 dark:text-[#F0F2F8] px-4 py-2.5 text-sm outline-none transition-shadow placeholder:text-gray-400 dark:placeholder:text-[#8B92A5] focus:border-transparent focus:ring-2"
                style={{
                  // @ts-expect-error CSS variable for focus ring
                  "--tw-ring-color": `${theme.colors.primary}40`,
                }}
                disabled={isTyping}
              />
              <button
                id="chatbot-send"
                onClick={handleSend}
                disabled={!input.trim() || isTyping}
                className="flex items-center justify-center h-10 w-10 rounded-full text-white transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110 active:scale-95"
                style={{ backgroundColor: theme.colors.primary }}
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keyframe animation */}
      <style jsx global>{`
        @keyframes chatbot-slide-up {
          from {
            opacity: 0;
            transform: translateY(20px) scale(0.95);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>
    </>
  );
}
