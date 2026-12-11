import { AssistantMarkdown } from "@/components/assistant/assistant-markdown";

export type ChatEntry =
  | { id: string; kind: "welcome"; text: string }
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "assistant"; text: string; streaming?: boolean }
  | { id: string; kind: "notice"; text: string };

export function ChatTranscript({ entries }: { entries: readonly ChatEntry[] }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {entries.map((entry) => (
        <ChatLine key={entry.id} entry={entry} />
      ))}
    </div>
  );
}

function ChatLine({ entry }: { entry: ChatEntry }) {
  if (entry.kind === "user") {
    return (
      <p className="ml-8 min-w-0 border border-accent/50 bg-paper px-3 py-3 font-sans text-base leading-relaxed wrap-anywhere text-ink sm:ml-16">
        {entry.text}
      </p>
    );
  }

  if (entry.kind === "assistant") {
    return (
      <div className="mr-8 min-w-0 border border-line bg-paper px-3 py-3 font-sans text-base leading-relaxed text-ink sm:mr-16">
        {entry.streaming ? (
          <span className="whitespace-pre-wrap wrap-anywhere">{entry.text}</span>
        ) : (
          <AssistantMarkdown text={entry.text} />
        )}
      </div>
    );
  }

  if (entry.kind === "notice") {
    return (
      <p className="mr-8 min-w-0 border border-line px-3 py-3 font-sans text-sm leading-relaxed wrap-anywhere text-muted sm:mr-16">
        <span className="mb-1 block font-mono text-[11px] tracking-[0.14em] text-accent-soft uppercase">Not an answer</span>
        {entry.text}
      </p>
    );
  }

  return <p className="max-w-[40rem] font-sans text-base leading-relaxed text-muted">{entry.text}</p>;
}
