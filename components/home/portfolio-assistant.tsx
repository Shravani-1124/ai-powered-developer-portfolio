"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ChatTranscript, type ChatEntry } from "@/components/assistant/chat-transcript";
import { PLACEHOLDER_LABEL, UNAVAILABLE_TEXT, WELCOME_TEXT, createConversationId } from "@/lib/assistant/api";
import { conversationHistory } from "@/lib/assistant/history";
import { exampleQuestions } from "@/lib/assistant/examples";
import { isAbortError, streamChatMessage } from "@/lib/assistant/stream";
import { appendChunk, completeReply, dropReply, stopReply } from "@/lib/assistant/stream-state";

export function PortfolioAssistant() {
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [entries, setEntries] = useState<ChatEntry[]>([{ id: "welcome", kind: "welcome", text: WELCOME_TEXT }]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const node = threadRef.current;
    if (!node) {
      return;
    }
    node.scrollTop = node.scrollHeight;
  }, [entries, pending, error]);

  async function ask(message: string) {
    const question = message.trim();
    if (!question || pending) {
      return;
    }

    const activeConversationId = conversationId ?? createConversationId();
    if (!conversationId) {
      setConversationId(activeConversationId);
    }

    const history = conversationHistory(entries);
    const userId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();
    const controller = new AbortController();
    abortRef.current = controller;
    setDraft("");
    setError("");
    setPending(true);
    setEntries((current) => [...current, { id: userId, kind: "user", text: question }]);

    try {
      const response = await streamChatMessage(
        { message: question, conversationId: activeConversationId, history },
        (chunk) => setEntries((current) => appendChunk(current, assistantId, chunk)),
        fetch,
        controller.signal,
      );
      if (response.status === "answered" && response.reply) {
        const reply = response.reply;
        setEntries((current) => completeReply(current, assistantId, reply));
      } else if (response.status === "unavailable") {
        setEntries((current) => dropReply(current, assistantId));
        setError(response.notice);
      } else {
        setEntries((current) => [
          ...dropReply(current, assistantId),
          { id: crypto.randomUUID(), kind: "notice", text: `${PLACEHOLDER_LABEL} ${response.notice}` },
        ]);
      }
    } catch (caught) {
      if (isAbortError(caught)) {
        setEntries((current) => stopReply(current, assistantId));
        setError("The reply was stopped.");
      } else {
        setEntries((current) => dropReply(current, assistantId));
        setError(caught instanceof Error && caught.message ? caught.message : UNAVAILABLE_TEXT);
      }
    } finally {
      abortRef.current = null;
      setPending(false);
      queueMicrotask(() => inputRef.current?.focus());
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(draft);
  }

  return (
    <section aria-labelledby={titleId} className="scroll-mt-24 border-t border-line pt-12 md:pt-16">
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-paper-deep px-5 py-7 sm:px-8 sm:py-9 md:px-10 md:py-11">
        <p className="font-mono text-[11px] tracking-[0.18em] text-accent-soft uppercase">Your AI portfolio assistant</p>
        <h2 id={titleId} className="mt-3 max-w-[18ch] font-display text-[clamp(2rem,5vw,3.25rem)] leading-[0.98] tracking-[-0.035em]">
          Curious about my work?
        </h2>
        <p className="mt-4 max-w-[38rem] font-sans text-base leading-relaxed text-muted md:text-lg">
          Ask my AI assistant about my projects, experience, skills and journey at IIT Bombay.
        </p>
        <div
          ref={threadRef}
          className="mt-8 max-h-[min(28rem,70dvh)] min-w-0 overflow-x-hidden overflow-y-auto pr-1"
        >
          <ChatTranscript entries={entries} />
          {pending ? (
            <p className="mt-3 font-sans text-sm text-muted" aria-live="polite">
              Writing a reply.
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-3 border border-line bg-paper px-3 py-3 font-sans text-sm leading-relaxed text-ink">
              {error}
            </p>
          ) : null}
        </div>
        <form onSubmit={send} className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-stretch">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Question</span>
            <input
              ref={inputRef}
              value={draft}
              maxLength={4000}
              disabled={pending}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Ask about my work"
              className="w-full rounded-xl border border-line bg-paper px-4 py-3.5 font-sans text-base text-ink outline-none placeholder:text-muted focus:border-accent disabled:opacity-60"
            />
          </label>
          {pending ? (
            <button
              type="button"
              onClick={stop}
              className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl border border-accent px-6 font-sans text-base text-accent-soft transition-colors duration-200 hover:bg-accent/10 hover:text-ink"
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={draft.trim().length === 0}
              className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl border border-accent px-6 font-sans text-base text-accent-soft transition-colors duration-200 hover:bg-accent/10 hover:text-ink disabled:opacity-60"
            >
              Send
            </button>
          )}
        </form>
        <ul className="mt-4 grid list-none gap-2 p-0 sm:grid-cols-2">
          {exampleQuestions.map((question) => (
            <li key={question} className="min-w-0">
              <button
                type="button"
                disabled={pending}
                onClick={() => void ask(question)}
                className="w-full min-h-11 rounded-xl border border-line px-3 py-2.5 text-left font-sans text-sm leading-snug text-ink transition-colors duration-200 hover:border-accent hover:text-accent-soft disabled:opacity-60"
              >
                {question}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
