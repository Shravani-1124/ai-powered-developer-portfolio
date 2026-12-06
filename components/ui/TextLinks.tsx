import Link from "next/link";
import type { NavItem } from "@/lib/navigation";

type TextLinksProps = {
  items: readonly NavItem[];
};

export function TextLinks({ items }: TextLinksProps) {
  return (
    <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="inline-flex min-h-11 items-center border-b border-accent pb-px font-sans text-base text-accent-soft transition-colors duration-200 hover:text-ink md:min-h-0"
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
