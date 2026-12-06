import { Reveal } from "@/components/motion/Reveal";
import { cn } from "@/lib/cn";

type PageHeaderProps = {
  kicker: string;
  title: string;
  meta?: string;
  lede?: string;
  className?: string;
};

export function PageHeader({ kicker, title, meta, lede, className }: PageHeaderProps) {
  return (
    <Reveal>
      <header className={cn("pt-12 md:pt-16", className)}>
        <p className="font-mono text-xs tracking-[0.08em] text-muted lowercase">{kicker}</p>
        <h1 className="mt-4 font-display text-[clamp(2.75rem,8vw,4.25rem)] font-medium leading-[0.92] tracking-[-0.035em] text-balance">
          {title}
        </h1>
        {meta ? <p className="mt-4 font-mono text-xs tracking-[0.04em] text-muted">{meta}</p> : null}
        {lede ? (
          <p className="mt-6 max-w-[36rem] font-sans text-lg leading-relaxed">{lede}</p>
        ) : null}
      </header>
    </Reveal>
  );
}
