"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { PLACEHOLDER_LABEL, UNAVAILABLE_TEXT, WELCOME_TEXT, createConversationId, postChatMessage } from "@/lib/assistant/api";

type ChatEntry =
  | { id: string; kind: "welcome"; text: string }
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "assistant"; text: string }
  | { id: string; kind: "notice"; text: string };

export function PortfolioChat() {
  const titleId = useId();
  const launcherRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [entries, setEntries] = useState<ChatEntry[]>([{ id: "welcome", kind: "welcome", text: WELCOME_TEXT }]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function close() {
    setOpen(false);
    launcherRef.current?.focus();
  }

  useEffect(() => {
    if (!open) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function openChat() {
    setConversationId((current) => current ?? createConversationId());
    setOpen(true);
    queueMicrotask(() => inputRef.current?.focus());
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || pending) {
      return;
    }
    const activeConversationId = conversationId ?? createConversationId();
    if (!conversationId) {
      setConversationId(activeConversationId);
    }

    setDraft("");
    setError("");
    setPending(true);
    setEntries((current) => [...current, { id: crypto.randomUUID(), kind: "user", text: message }]);

    try {
      const response = await postChatMessage({ message, conversationId: activeConversationId });
      if (response.status === "answered" && response.reply) {
        const reply = response.reply;
        setEntries((current) => [...current, { id: crypto.randomUUID(), kind: "assistant", text: reply }]);
      } else if (response.status === "unavailable") {
        setError(response.notice);
      } else {
        setEntries((current) => [
          ...current,
          { id: crypto.randomUUID(), kind: "notice", text: `${PLACEHOLDER_LABEL} ${response.notice}` },
        ]);
      }
    } catch {
      setError(UNAVAILABLE_TEXT);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-end px-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-6">
      <div className="pointer-events-auto flex w-full max-w-[24rem] flex-col items-end gap-3">
        {open ? (
          <section
            role="dialog"
            aria-labelledby={titleId}
            className="flex max-h-[min(36rem,calc(100dvh-8.5rem))] w-full flex-col border border-line bg-paper shadow-[0_16px_50px_rgba(0,0,0,0.35)]"
          >
            <header className="flex items-start justify-between gap-4 border-b border-line px-4 py-4">
              <div>
                <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Assistant</p>
                <h2 id={titleId} className="mt-2 font-display text-2xl tracking-[-0.03em]">
                  Ask the portfolio.
                </h2>
              </div>
              <button
                type="button"
                onClick={close}
                className="inline-flex min-h-11 items-center border border-line px-3 font-sans text-sm text-muted hover:text-ink"
              >
                Close
              </button>
            </header>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
              {entries.map((entry) => (
                <ChatLine key={entry.id} entry={entry} />
              ))}
              {pending ? <p className="font-sans text-sm text-muted">Sending the question.</p> : null}
              {error ? (
                <p role="alert" className="border border-line bg-paper-deep px-3 py-3 font-sans text-sm leading-relaxed text-ink">
                  {error}
                </p>
              ) : null}
            </div>
            <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Question</span>
                <input
                  ref={inputRef}
                  value={draft}
                  maxLength={4000}
                  disabled={pending}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Ask about a project"
                  className="w-full border border-line bg-paper-deep px-3 py-3 font-sans text-base text-ink outline-none placeholder:text-muted focus:border-accent disabled:opacity-60"
                />
              </label>
              <button
                type="submit"
                disabled={pending || !conversationId || draft.trim().length === 0}
                className="inline-flex min-h-11 shrink-0 items-center border border-accent px-4 font-sans text-base text-accent-soft hover:text-ink disabled:opacity-60"
              >
                Send
              </button>
            </form>
          </section>
        ) : null}
        <button
          ref={launcherRef}
          type="button"
          aria-expanded={open}
          onClick={() => (open ? close() : openChat())}
          className="inline-flex min-h-11 items-center border border-accent bg-paper px-4 font-sans text-base text-accent-soft hover:text-ink"
        >
          {open ? "Close chat" : "Ask"}
        </button>
      </div>
    </div>
  );
}

function ChatLine({ entry }: { entry: ChatEntry }) {
  if (entry.kind === "user") {
    return (
      <p className="ml-8 border border-accent/50 bg-paper-deep px-3 py-3 font-sans text-base leading-relaxed text-ink">{entry.text}</p>
    );
  }

  if (entry.kind === "assistant") {
    return (
      <p className="mr-8 border border-line bg-paper-deep px-3 py-3 font-sans text-base leading-relaxed text-ink">{entry.text}</p>
    );
  }

  if (entry.kind === "notice") {
    return (
      <p className="mr-8 border border-line px-3 py-3 font-sans text-sm leading-relaxed text-muted">
        <span className="mb-1 block font-mono text-[11px] tracking-[0.14em] text-accent-soft uppercase">Not an answer</span>
        {entry.text}
      </p>
    );
  }

  return <p className="mr-8 font-sans text-base leading-relaxed text-ink">{entry.text}</p>;
}
