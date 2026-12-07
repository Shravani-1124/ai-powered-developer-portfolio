import { cn } from "@/lib/cn";
import { externalAnchorProps, type ProjectLink } from "@/lib/content/format";

type ProjectLinksProps = {
  links: readonly ProjectLink[];
  className?: string;
};

export function ProjectLinks({ links, className }: ProjectLinksProps) {
  if (links.length === 0) {
    return null;
  }

  return (
    <ul className={cn("flex list-none flex-col gap-1 p-0 sm:flex-row sm:flex-wrap sm:gap-x-8 sm:gap-y-1", className)}>
      {links.map((link) => (
        <li key={link.id} className="max-w-full">
          <a
            href={link.href}
            {...externalAnchorProps(link.href)}
            className="inline-flex min-h-11 max-w-full items-center border-b border-accent px-1 pb-px font-sans text-[15px] text-accent-soft transition-colors duration-200 hover:border-accent-soft hover:bg-accent/10 hover:text-accent-soft sm:text-base md:min-h-0"
          >
            {link.label}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
