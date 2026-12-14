"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Search, Send, Users, X } from "lucide-react";
import type { FlashcardShareRecipient } from "@lms/types";
import Modal from "@/components/common/Modal";
import { field, primaryButton, secondaryButton } from "./styles";
import { isReadableError } from '@/lib/readable-error';

interface ShareDeckModalProps {
  open: boolean;
  deckId: string;
  deckTitle: string;
  cardCount: number;
  onClose: () => void;
}

const STATUS_LABEL = { PENDING: "Sent", ADDED: "Added", DISMISSED: "Dismissed" } as const;

/** ICS: send a copy of one of your decks to classmates. */
export default function ShareDeckModal({ open, deckId, deckTitle, cardCount, onClose }: ShareDeckModalProps) {
  const [query, setQuery] = useState("");
  const [recipients, setRecipients] = useState<FlashcardShareRecipient[]>([]);
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentCount, setSentCount] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length === 1) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ deckId });
        if (q) params.set("q", q);
        const res = await fetch(`/api/flashcards/shares/recipients?${params}`, { signal: controller.signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Classmates could not be loaded.");
        setRecipients(data.recipients);
      } catch (err) {
        if (!controller.signal.aborted) setError(isReadableError(err) ? err.message : "Classmates could not be loaded.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, q ? 250 : 0);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [open, query, deckId, sentCount]);

  const close = () => {
    if (sending) return;
    setQuery("");
    setSelected(new Map());
    setMessage("");
    setError(null);
    setSentCount(null);
    onClose();
  };

  const toggle = (recipient: FlashcardShareRecipient) => {
    setSentCount(null);
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(recipient.id)) next.delete(recipient.id);
      else if (next.size < 50) next.set(recipient.id, recipient.name);
      return next;
    });
  };

  const send = async () => {
    if (selected.size === 0) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/flashcards/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deckId, recipientIds: [...selected.keys()], message: message.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "The deck could not be shared.");
      setSentCount(data.shared);
      setSelected(new Map());
      setMessage("");
    } catch (err) {
      setError(isReadableError(err) ? err.message : "The deck could not be shared.");
    } finally {
      setSending(false);
    }
  };

  const heading = useMemo(() => (query.trim().length >= 2 ? "Search results" : "Your classmates"), [query]);

  return (
    <Modal open={open} title="Share deck" onClose={close}>
      <div className="space-y-4">
        <p className="text-sm/6 text-secondary-theme">
          Send <strong className="text-primary-theme">{deckTitle}</strong> ({cardCount} card{cardCount === 1 ? "" : "s"}). Each classmate gets their own copy to study and edit; your deck and progress stay yours.
        </p>
        {cardCount === 0 && <p role="status" className="rounded-xl bg-canvas p-3 text-sm text-secondary-theme">Add at least one card before sharing.</p>}

        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-theme" />
          <input
            type="search"
            aria-label="Search ICS students by name or student number"
            placeholder="Search by name or student number"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`${field} pl-9`}
          />
        </div>

        {selected.size > 0 && (
          <ul aria-label="Selected" className="flex flex-wrap gap-1.5">
            {[...selected].map(([id, name]) => (
              <li key={id} className="inline-flex items-center gap-1 rounded-full bg-canvas py-1 pl-3 pr-1 text-sm text-primary-theme">
                {name}
                <button type="button" aria-label={`Remove ${name}`} onClick={() => setSelected((prev) => { const next = new Map(prev); next.delete(id); return next; })} className="grid size-7 cursor-pointer place-items-center rounded-full hover:bg-surface">
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <section aria-labelledby="share-recipient-heading">
          <h3 id="share-recipient-heading" className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary-theme">{heading}</h3>
          <div className="max-h-72 overflow-y-auto rounded-xl border border-theme">
            {loading && recipients.length === 0 ? (
              <p role="status" className="p-4 text-sm text-secondary-theme">Loading…</p>
            ) : recipients.length === 0 ? (
              <p className="flex items-center gap-2 p-4 text-sm text-secondary-theme">
                <Users aria-hidden="true" className="size-4" />
                {query.trim().length >= 2 ? "No ICS students match that search." : "No classmates found yet. Search for a student by name instead."}
              </p>
            ) : (
              <ul className="[&>li+li]:border-t [&>li+li]:border-theme">
                {recipients.map((recipient) => {
                  const checked = selected.has(recipient.id);
                  return (
                    <li key={recipient.id}>
                      <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-canvas">
                        <input type="checkbox" checked={checked} onChange={() => toggle(recipient)} className="size-4 accent-(--action-bg)" />
                        <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-canvas text-sm font-semibold text-primary-theme">
                          {recipient.avatarUrl
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={recipient.avatarUrl} alt="" className="size-full object-cover" />
                            : recipient.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-primary-theme">{recipient.name}</span>
                          <span className="block truncate text-xs text-secondary-theme">
                            {[recipient.section, recipient.isClassmate ? "Classmate" : ""].filter(Boolean).join(" · ") || "ICS student"}
                          </span>
                        </span>
                        {recipient.shareStatus && (
                          <span className="shrink-0 rounded-md bg-canvas px-2 py-1 text-xs font-medium text-secondary-theme">{STATUS_LABEL[recipient.shareStatus]}</span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <label className="block space-y-1.5 text-sm font-semibold text-primary-theme">
          <span>Message <span className="font-normal text-secondary-theme">(optional)</span></span>
          <textarea value={message} maxLength={300} rows={2} onChange={(event) => setMessage(event.target.value)} className={`${field} resize-y font-normal`} placeholder="e.g. Reviewer for Friday's quiz" />
        </label>

        {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-800 dark:text-rose-300">{error}</p>}
        {sentCount !== null && (
          <p role="status" className="flex items-center gap-2 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-300">
            <Check aria-hidden="true" className="size-4" /> Shared with {sentCount} {sentCount === 1 ? "student" : "students"}. They&apos;ll find it under &ldquo;Shared with you&rdquo;.
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t border-theme pt-4">
          <button type="button" onClick={close} className={secondaryButton}>{sentCount !== null ? "Done" : "Cancel"}</button>
          <button type="button" onClick={send} disabled={sending || selected.size === 0 || cardCount === 0} className={primaryButton}>
            <Send aria-hidden="true" className="size-4" />
            {sending ? "Sharing…" : selected.size ? `Share with ${selected.size}` : "Share"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

