import { Container } from "@/components/layout/Container";

type SiteFooterProps = {
  name: string;
  location: string;
};

export function SiteFooter({ name, location }: SiteFooterProps) {
  return (
    <footer className="mt-24 border-t border-line">
      <Container className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 py-5 font-mono text-xs tracking-[0.04em] text-muted">
        <p>{name}</p>
        <p>{location}</p>
      </Container>
    </footer>
  );
}
