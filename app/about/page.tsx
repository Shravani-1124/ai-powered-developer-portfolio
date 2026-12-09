import Image from "next/image";
import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TextLinks } from "@/components/ui/TextLinks";
import { getPortfolio } from "@/lib/content/repository";
import { secondaryNav } from "@/lib/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getPortfolio().getProfile();

  return {
    title: "About",
    description: `${profile.name}, an Engineering Physics undergraduate at IIT Bombay.`,
  };
}

export default async function AboutPage() {
  const profile = await getPortfolio().getProfile();
  const portrait = profile.portrait;

  return (
    <Container className="pb-4">
      <PageHeader kicker="About" title="The person behind the projects" />
      <figure className="mt-10 max-w-[220px]">
        {portrait?.src ? (
          <div className="relative h-[260px] border border-line bg-paper-deep">
            <Image src={portrait.src} alt={portrait.alt} fill className="object-cover" sizes="220px" />
          </div>
        ) : (
          <div aria-hidden="true" className="h-[260px] border border-line bg-paper-deep" />
        )}
        {portrait?.src ? null : (
          <figcaption className="mt-2 font-mono text-xs tracking-[0.04em] text-muted">Photograph to be added</figcaption>
        )}
      </figure>
      <div className="mt-8 max-w-[38rem] space-y-4">
        {profile.biography.map((paragraph) => (
          <p key={paragraph} className="font-sans text-lg leading-relaxed text-muted">
            {paragraph}
          </p>
        ))}
      </div>
      <section aria-label="Current interests">
        <SectionHeading>Current interests</SectionHeading>
        <ul className="mt-4 max-w-[38rem] list-none p-0">
          {profile.interests.map((interest) => (
            <li key={interest} className="border-t border-line py-3 font-sans text-[15px] text-muted last:border-b">
              {interest}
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
