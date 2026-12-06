import type { ReactNode } from "react";

type SectionHeadingProps = {
  children: ReactNode;
};

export function SectionHeading({ children }: SectionHeadingProps) {
  return (
    <h2 className="mt-16 font-mono text-xs font-normal tracking-[0.08em] text-muted lowercase md:mt-24">
      {children}
    </h2>
  );
}
