import { Container } from "@/components/layout/Container";
import { Reveal } from "@/components/motion/Reveal";
import { DefinitionList } from "@/components/ui/DefinitionList";
import { EntryList } from "@/components/ui/EntryList";
import { ProjectList } from "@/components/ui/ProjectList";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { SkillGroups } from "@/components/ui/SkillGroups";
import { TextLinks } from "@/components/ui/TextLinks";
import { contactItems, educationToTimeline, experienceToTimeline } from "@/lib/content/format";
import { getPortfolio } from "@/lib/content/repository";
import { secondaryNav } from "@/lib/navigation";

export default async function HomePage() {
  const portfolio = getPortfolio();
  const [profile, contact, projects, skills, experience, education] = await Promise.all([
    portfolio.getProfile(),
    portfolio.getContact(),
    portfolio.getFeaturedProjects(),
    portfolio.getSkills(),
    portfolio.getExperience(),
    portfolio.getEducation(),
  ]);

  return (
    <Container className="pb-4">
      <Reveal>
        <header className="pt-16 md:pt-24">
          <p className="font-mono text-xs tracking-[0.08em] text-muted">{profile.role}</p>
          <h1 className="mt-4 max-w-[20ch] font-display text-[clamp(2.5rem,6.5vw,4.25rem)] font-medium leading-[0.96] tracking-[-0.035em] text-balance">
            {profile.headline}
          </h1>
          <div className="mt-6 max-w-[38rem] space-y-4">
            {profile.introduction.map((paragraph) => (
              <p key={paragraph} className="font-sans text-lg leading-relaxed text-muted">
                {paragraph}
              </p>
            ))}
          </div>
          <TextLinks
            items={[
              { href: "/projects", label: "Explore Projects" },
              { href: "/contact", label: "Get in Touch" },
            ]}
          />
        </header>
      </Reveal>
      <section aria-label="Selected projects">
        <SectionHeading>Selected work</SectionHeading>
        <ProjectList projects={projects} />
      </section>
      <section aria-label="Technical interests and skills">
        <SectionHeading>Interests and skills</SectionHeading>
        <SkillGroups groups={skills} headingLevel="h3" />
        <h3 className="mt-10 font-display text-[1.375rem] font-medium leading-tight">Current interests</h3>
        <ul className="mt-4 max-w-[38rem] list-none p-0">
          {profile.interests.map((interest) => (
            <li key={interest} className="border-t border-line py-3 font-sans text-[15px] text-muted last:border-b">
              {interest}
            </li>
          ))}
        </ul>
        <TextLinks items={secondaryNav} />
      </section>
      <section aria-label="Experience">
        <SectionHeading>Experience</SectionHeading>
        <EntryList
          entries={experienceToTimeline(experience)}
          emptyLabel="Experience will be added here."
          headingLevel="h3"
        />
      </section>
      <section aria-label="Education">
        <SectionHeading>Education</SectionHeading>
        <EntryList
          entries={educationToTimeline(education)}
          emptyLabel="Education will be added here."
          headingLevel="h3"
        />
      </section>
      <section aria-label="Contact">
        <SectionHeading>Contact</SectionHeading>
        <p className="mt-6 max-w-[36rem] font-sans text-lg leading-relaxed">{contact.line}</p>
        <p className="mt-4 max-w-[36rem] font-sans text-[15px] leading-relaxed text-muted">{contact.note}</p>
        <DefinitionList items={contactItems(contact)} />
      </section>
    </Container>
  );
}
