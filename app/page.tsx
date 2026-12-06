import { Container } from "@/components/layout/Container";
import { Reveal } from "@/components/motion/Reveal";
import { DefinitionList } from "@/components/ui/DefinitionList";
import { EntryList } from "@/components/ui/EntryList";
import { ProjectList } from "@/components/ui/ProjectList";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { SkillGroups } from "@/components/ui/SkillGroups";
import { TextLinks } from "@/components/ui/TextLinks";
import { about, contactChannels, education, experience, getProjects, skills } from "@/lib/content/placeholders";
import { site } from "@/lib/site";

export default function HomePage() {
  return (
    <Container className="pb-4">
      <Reveal>
        <header className="pt-16 md:pt-24">
          <p className="font-mono text-xs tracking-[0.08em] text-muted">{site.role}</p>
          <h1 className="mt-4 font-display text-[clamp(2.875rem,9vw,4.75rem)] font-medium leading-[0.92] tracking-[-0.035em] text-balance">
            {site.name}
          </h1>
          <p className="mt-6 max-w-[36rem] font-sans text-lg leading-relaxed">{site.opening}</p>
        </header>
      </Reveal>
      <section aria-label="Selected projects">
        <SectionHeading>Selected work</SectionHeading>
        <ProjectList projects={getProjects()} />
      </section>
      <section aria-label="Technical interests and skills">
        <SectionHeading>Interests and skills</SectionHeading>
        <SkillGroups groups={skills} headingLevel="h3" />
        <h3 className="mt-10 font-display text-[1.375rem] font-medium leading-tight">Interests</h3>
        <ul className="mt-4 max-w-[38rem] list-none p-0">
          {about.interests.map((interest) => (
            <li key={interest.id} className="border-t border-line py-3 font-sans text-[15px] text-muted last:border-b">
              {interest.label}
            </li>
          ))}
        </ul>
        <TextLinks
          items={[
            { href: "/skills", label: "Skills" },
            { href: "/about", label: "About" },
          ]}
        />
      </section>
      <section aria-label="Experience">
        <SectionHeading>Experience</SectionHeading>
        <EntryList entries={experience} emptyLabel="Experience placeholder." headingLevel="h3" />
      </section>
      <section aria-label="Education">
        <SectionHeading>Education</SectionHeading>
        <EntryList entries={education} emptyLabel="Education placeholder." headingLevel="h3" />
      </section>
      <section aria-label="Contact">
        <SectionHeading>Contact</SectionHeading>
        <p className="mt-6 max-w-[36rem] font-sans text-lg leading-relaxed">{site.contactLine}</p>
        <DefinitionList items={contactChannels} />
      </section>
    </Container>
  );
}
