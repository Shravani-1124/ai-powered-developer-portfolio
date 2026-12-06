import { Container } from "@/components/layout/Container";
import { site } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <Container className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 py-5 font-mono text-xs tracking-[0.04em] text-muted">
        <p>{site.name}</p>
        <p>{site.location}</p>
      </Container>
    </footer>
  );
}
