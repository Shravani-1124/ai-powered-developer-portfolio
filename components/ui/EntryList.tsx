import type { TimelineView } from "@/lib/content/types";

type EntryListProps = {
  entries: readonly TimelineView[];
  emptyLabel: string;
  headingLevel?: "h2" | "h3";
};

export function EntryList({ entries, emptyLabel, headingLevel = "h2" }: EntryListProps) {
  const Title = headingLevel;

  if (entries.length === 0) {
    return <p className="mt-8 font-sans text-lg text-muted">{emptyLabel}</p>;
  }

  return (
    <ol className="mt-8 list-none p-0">
      {entries.map((entry) => (
        <li key={entry.id} className="border-t border-line py-6 last:border-b">
          {entry.dates ? <p className="font-mono text-xs tracking-[0.04em] text-muted">{entry.dates}</p> : null}
          <Title className="mt-2 font-display text-[1.625rem] font-medium leading-tight">{entry.title}</Title>
          <p className="mt-2 font-sans text-sm">{entry.organization}</p>
          {entry.detail ? (
            <p className="mt-3 max-w-[38rem] font-sans text-[15px] leading-relaxed text-muted">{entry.detail}</p>
          ) : null}
          {entry.lists.map((list) => (
            <div key={list.id} className="mt-4">
              {list.label ? <p className="font-mono text-xs tracking-[0.04em] text-muted">{list.label}</p> : null}
              <ul className="mt-2 max-w-[38rem] list-none p-0">
                {list.items.map((item) => (
                  <li
                    key={item}
                    className="border-t border-line py-3 font-sans text-[15px] leading-relaxed text-muted last:border-b"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}
