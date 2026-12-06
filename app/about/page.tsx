import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TextLinks } from "@/components/ui/TextLinks";
import { about } from "@/lib/content/placeholders";
import { secondaryNav } from "@/lib/navigation";

export const metadata: Metadata = {
  title: "About",
  description: "About page. Biography and interests are placeholders.",
};

export default function AboutPage() {
  return (
    <Container className="pb-4">
      <PageHeader kicker="About" title="About" />
      <figure className="mt-10 max-w-[220px]">
        <div aria-hidden="true" className="h-[260px] border border-line bg-paper-deep" />
        <figcaption className="mt-2 font-mono text-xs tracking-[0.04em] text-muted">
          Photograph placeholder
        </figcaption>
      </figure>
      <div className="mt-8 max-w-[38rem] space-y-4">
        {about.biography.map((paragraph) => (
          <p key={paragraph.id} className="font-sans text-lg leading-relaxed text-muted">
            {paragraph.label}
          </p>
        ))}
      </div>
      <section aria-label="Interests">
        <SectionHeading>Interests</SectionHeading>
        <ul className="mt-4 max-w-[38rem] list-none p-0">
          {about.interests.map((interest) => (
            <li
              key={interest.id}
              className="border-t border-line py-3 font-sans text-[15px] text-muted last:border-b"
            >
              {interest.label}
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Also on this site">
        <SectionHeading>Also on this site</SectionHeading>
        <TextLinks items={secondaryNav} />
      </section>
    </Container>
  );
}
