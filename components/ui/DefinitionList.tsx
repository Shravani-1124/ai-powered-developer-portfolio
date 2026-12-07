import { externalAnchorProps } from "@/lib/content/format";

export type DefinitionItem = {
  id: string;
  term: string;
  detail: string;
  href?: string;
};

type DefinitionListProps = {
  items: readonly DefinitionItem[];
};

export function DefinitionList({ items }: DefinitionListProps) {
  return (
    <dl className="mt-10">
      {items.map((item) => (
        <div
          key={item.id}
          className="grid gap-1 border-t border-line py-4 last:border-b md:grid-cols-[9rem_minmax(0,1fr)] md:items-baseline md:gap-4"
        >
          <dt className="font-mono text-xs tracking-[0.04em] text-muted">{item.term}</dt>
          <dd className="min-w-0 font-sans text-base break-words">
            {item.href ? (
              <a
                href={item.href}
                {...externalAnchorProps(item.href)}
                className="break-all text-accent-soft underline decoration-accent underline-offset-4 transition-colors duration-200 hover:bg-accent/10 hover:decoration-accent-soft hover:text-accent-soft"
              >
                {item.detail}
              </a>
            ) : (
              item.detail
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
