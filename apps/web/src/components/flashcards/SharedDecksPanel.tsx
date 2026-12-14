"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, Inbox, Plus, X } from "lucide-react";
import type { FlashcardDeck, FlashcardShareDetail, ReceivedFlashcardShare } from "@lms/types";
import Modal from "@/components/common/Modal";
import FlashcardIcon from "@/components/icons/FlashcardIcon";
import { panel, primaryButton, secondaryButton } from "./styles";
import { isReadableError } from '@/lib/readable-error';

interface SharedDecksPanelProps {
  /** Called with the student's own copy after they add a shared deck. */
  onAdded: (deck: FlashcardDeck) => void;
  /** Scroll into view on load (e.g. arriving from a notification). */
  focus?: boolean;
}

/** ICS: decks classmates sent you, waiting to be added or dismissed. */
export default function SharedDecksPanel({ onAdded, focus }: SharedDecksPanelProps) {
  const [shares, setShares] = useState<ReceivedFlashcardShare[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<FlashcardShareDetail | null>(null);
  const [previewLoading, setPreviewLoading] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/flashcards/shares");
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setShares(data.shares);
    } catch {
      // The rest of the page works without this list; stay quiet.
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (focus && loaded) document.getElementById("shared-decks")?.scrollIntoView({ block: "start" });
  }, [focus, loaded]);

  const respond = async (share: ReceivedFlashcardShare, action: "add" | "dismiss") => {
    setBusyId(share.id);
    setError(null);
    try {
      const res = await fetch("/api/flashcards/shares", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: share.id, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Something went wrong.");
      setShares((prev) => prev.filter((item) => item.id !== share.id));
      setPreview(null);
      if (action === "add" && data.deck) onAdded(data.deck);
    } catch (err) {
      setError(isReadableError(err) ? err.message : "Something went wrong.");
      void load();
    } finally {
      setBusyId(null);
    }
  };

  const openPreview = async (share: ReceivedFlashcardShare) => {
    setPreviewLoading(share.id);
    setError(null);
    try {
      const res = await fetch(`/api/flashcards/shares?id=${encodeURIComponent(share.id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "This deck could not be opened.");
      setPreview(data);
    } catch (err) {
      setError(isReadableError(err) ? err.message : "This deck could not be opened.");
    } finally {
      setPreviewLoading(null);
    }
  };

  if (!loaded || (shares.length === 0 && !error)) return null;

  return (
    <section id="shared-decks" aria-labelledby="shared-decks-heading" className={`mb-6 scroll-mt-20 p-4 sm:p-5 ${panel}`}>
      <div className="mb-3 flex items-center gap-2">
        <Inbox aria-hidden="true" className="size-5 text-primary-theme" />
        <h2 id="shared-decks-heading" className="text-lg font-semibold tracking-tight text-primary-theme">Shared with you</h2>
        <span className="rounded-full bg-canvas px-2 py-0.5 text-xs font-semibold text-secondary-theme">{shares.length}</span>
      </div>
      {error && <p role="alert" className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-800 dark:text-rose-300">{error}</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {shares.map((share) => (
          <li key={share.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-theme p-4">
            <div className="flex min-w-0 items-start gap-3">
              <span className="relative grid size-9 shrink-0 place-items-center rounded-lg bg-canvas text-primary-theme">
                <FlashcardIcon aria-hidden="true" className="size-5" />
                <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-(--bg-surface)" style={{ backgroundColor: share.color }} />
              </span>
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <h3 className="font-semibold text-primary-theme">{share.title}</h3>
                <p className="text-sm text-secondary-theme">From {share.senderName} · {share.cardCount} card{share.cardCount === 1 ? "" : "s"}</p>
                {share.message && <p className="mt-1 text-sm italic text-secondary-theme">&ldquo;{share.message}&rdquo;</p>}
              </div>
            </div>
            <div className="mt-auto flex flex-wrap gap-2">
              <button type="button" disabled={busyId === share.id} onClick={() => respond(share, "add")} className={primaryButton}>
                <Plus aria-hidden="true" className="size-4" /> {busyId === share.id ? "Adding…" : "Add to my decks"}
              </button>
              <button type="button" disabled={previewLoading === share.id} onClick={() => openPreview(share)} className={secondaryButton}>
                <Eye aria-hidden="true" className="size-4" /> {previewLoading === share.id ? "Opening…" : "Preview"}
              </button>
              <button type="button" disabled={busyId === share.id} onClick={() => respond(share, "dismiss")} className={secondaryButton} aria-label={`Dismiss ${share.title}`}>
                <X aria-hidden="true" className="size-4" /> Dismiss
              </button>
            </div>
          </li>
        ))}
      </ul>

      <Modal open={!!preview} title={preview ? preview.title : "Preview"} onClose={() => setPreview(null)}>
        {preview && (
          <div className="space-y-4">
            <p className="text-sm text-secondary-theme">From {preview.senderName} · {preview.cards.length} card{preview.cards.length === 1 ? "" : "s"}</p>
            {preview.description && <p className="text-sm/6 text-secondary-theme">{preview.description}</p>}
            <ol className="max-h-96 space-y-2 overflow-y-auto">
              {preview.cards.map((card, index) => (
                <li key={card.id} className="rounded-xl border border-theme p-3 text-sm">
                  <p className="font-semibold text-primary-theme [overflow-wrap:anywhere]"><span className="text-secondary-theme">{index + 1}.</span> {card.front}</p>
                  <p className="mt-1 whitespace-pre-wrap text-secondary-theme [overflow-wrap:anywhere]">{card.back}</p>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap justify-end gap-2 border-t border-theme pt-4">
              <button type="button" onClick={() => setPreview(null)} className={secondaryButton}>Close</button>
              <button type="button" disabled={busyId === preview.id} onClick={() => respond(preview, "add")} className={primaryButton}>
                <Plus aria-hidden="true" className="size-4" /> Add to my decks
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
