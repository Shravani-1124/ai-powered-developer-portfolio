import type { SkillGroup } from "@/lib/content/types";

type SkillGroupsProps = {
  groups: readonly SkillGroup[];
  headingLevel?: "h2" | "h3";
};

export function SkillGroups({ groups, headingLevel = "h2" }: SkillGroupsProps) {
  const Title = headingLevel;

  return (
    <div className="mt-8 grid gap-8 md:grid-cols-3">
      {groups.map((group) => (
        <section key={group.id} className="border-t border-line pt-4">
          <Title className="font-display text-[1.375rem] font-medium leading-tight">{group.label}</Title>
          <ul className="mt-3 list-none p-0">
            {group.items.map((item) => (
              <li key={item.id} className="font-sans text-[15px] leading-relaxed text-muted">
                {item.label}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
