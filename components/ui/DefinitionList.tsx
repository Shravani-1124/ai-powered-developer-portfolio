export type DefinitionItem = {
  id: string;
  term: string;
  detail: string;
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
          <dd className="font-sans text-base">{item.detail}</dd>
        </div>
      ))}
    </dl>
  );
}
