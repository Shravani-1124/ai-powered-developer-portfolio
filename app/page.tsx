import Link from "next/link";
import { PortfolioAssistant } from "@/components/home/portfolio-assistant";
import { Container } from "@/components/layout/Container";
import { Reveal } from "@/components/motion/Reveal";
import { DefinitionList } from "@/components/ui/DefinitionList";
import { EntryList } from "@/components/ui/EntryList";
import { ProfilePortrait } from "@/components/ui/ProfilePortrait";
import { ProjectList } from "@/components/ui/ProjectList";
import { SkillGroups } from "@/components/ui/SkillGroups";
import { TextLinks } from "@/components/ui/TextLinks";
import { contactItems, educationToTimeline, experienceToTimeline, leadershipToTimeline } from "@/lib/content/format";
import { displayedPortrait } from "@/lib/content/profile-portrait";
import { getPortfolio } from "@/lib/content/repository";
import type { EducationEntry } from "@/lib/content/types";
import { profileSections } from "@/lib/navigation";

export default async function HomePage() {
  const portfolio = getPortfolio();
  const [profile, contact, projects, skills, experience, education, leadership, achievements] = await Promise.all([
    portfolio.getProfile(),
    portfolio.getContact(),
    portfolio.getFeaturedProjects(),
    portfolio.getSkills(),
    portfolio.getExperience(),
    portfolio.getEducation(),
    portfolio.getLeadership(),
    portfolio.getAchievements(),
  ]);
  const portrait = displayedPortrait(profile.portrait, profile.name);
  const [lead, ...moreIntroduction] = profile.introduction;
  const aboutParagraphs = [...moreIntroduction, ...profile.biography];

  return (
    <Container className="pb-8">
      <Reveal>
        <header className="grid items-start gap-8 pt-10 md:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] md:gap-12 md:pt-16 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <figure className="w-full max-w-[17rem] md:max-w-none">
            <ProfilePortrait src={portrait.src} alt={portrait.alt} className="rounded-2xl" />
          </figure>
          <div className="min-w-0">
            <p className="font-mono text-[11px] tracking-[0.18em] text-accent-soft uppercase">{profile.role}</p>
            <h1 className="mt-3 font-display text-[clamp(2.6rem,6vw,4.25rem)] font-medium leading-[0.95] tracking-[-0.035em]">
              {profile.name}
            </h1>
            <p className="mt-4 max-w-[34rem] font-display text-[clamp(1.35rem,2.4vw,1.85rem)] leading-snug tracking-[-0.03em] text-balance">
              {profile.headline}
            </p>
            {lead ? <p className="mt-4 max-w-[38rem] font-sans text-base leading-relaxed text-muted md:text-lg">{lead}</p> : null}
            <EducationLine entries={education} />
            <TextLinks
              items={[
                { href: "/projects", label: "Projects" },
                { href: "/contact", label: "Contact" },
              ]}
            />
          </div>
        </header>
      </Reveal>

      {aboutParagraphs.length > 0 || profile.interests.length > 0 ? (
        <section aria-label="About" className="scroll-mt-24 border-t border-line pt-12 md:pt-16">
          <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">About</p>
          <h2 className="mt-3 font-display text-[clamp(1.75rem,4vw,2.5rem)] font-medium tracking-[-0.03em]">About me</h2>
          <div className="mt-6 max-w-[40rem] space-y-4">
            {aboutParagraphs.map((paragraph) => (
              <p key={paragraph} className="font-sans text-base leading-relaxed text-muted md:text-lg">
                {paragraph}
              </p>
            ))}
          </div>
          {profile.interests.length > 0 ? (
            <ul className="mt-8 max-w-[40rem] list-none p-0">
              {profile.interests.map((interest) => (
                <li key={interest} className="border-t border-line py-3 font-sans text-[15px] text-muted last:border-b">
                  {interest}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section aria-label="Explore my profile" className="scroll-mt-24 border-t border-line pt-12 md:pt-16">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Profile</p>
        <h2 className="mt-3 font-display text-[clamp(1.75rem,4vw,2.5rem)] font-medium tracking-[-0.03em]">Explore my profile</h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {profileSections.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className="group flex min-h-36 min-w-0 flex-col justify-between border border-line bg-paper-deep p-5 transition-colors duration-200 hover:border-accent"
            >
              <span className="font-display text-[1.65rem] leading-tight transition-colors duration-200 group-hover:text-accent-soft">
                {section.label}
              </span>
              <span className="mt-4 font-sans text-sm leading-relaxed text-muted">{section.description}</span>
            </Link>
          ))}
        </div>
      </section>

      <PortfolioAssistant />

      <section aria-label="Selected projects" className="scroll-mt-24 border-t border-line pt-12 md:pt-16">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Work</p>
        <h2 className="mt-3 font-display text-[clamp(1.75rem,4vw,2.5rem)] font-medium tracking-[-0.03em]">Selected projects</h2>
        <ProjectList projects={projects} />
      </section>

      <section aria-label="Experience" className="scroll-mt-24 border-t border-line pt-12 md:pt-16">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Work</p>
        <h2 className="mt-3 font-display text-[clamp(1.75rem,4vw,2.5rem)] font-medium tracking-[-0.03em]">Experience</h2>
        <EntryList entries={experienceToTimeline(experience)} emptyLabel="Experience will be added here." headingLevel="h3" />
      </section>

      <section id="skills" aria-label="Skills" className="scroll-mt-24 border-t border-line pt-12 md:pt-16">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Profile</p>
        <h2 className="mt-3 font-display text-[clamp(1.75rem,4vw,2.5rem)] font-medium tracking-[-0.03em]">Skills</h2>
        <SkillGroups groups={skills} headingLevel="h3" />
      </section>

      <section id="leadership" aria-label="Leadership" className="scroll-mt-24 border-t border-line pt-12 md:pt-16">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Profile</p>
        <h2 className="mt-3 font-display text-[clamp(1.75rem,4vw,2.5rem)] font-medium tracking-[-0.03em]">Leadership</h2>
        <EntryList
          entries={leadershipToTimeline(leadership)}
          emptyLabel="Leadership will be added here."
          headingLevel="h3"
        />
      </section>

      <section id="achievements" aria-label="Achievements" className="scroll-mt-24 border-t border-line pt-12 md:pt-16">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Profile</p>
        <h2 className="mt-3 font-display text-[clamp(1.75rem,4vw,2.5rem)] font-medium tracking-[-0.03em]">Achievements</h2>
        {achievements.length === 0 ? (
          <p className="mt-6 font-sans text-lg text-muted">Achievements will be added here.</p>
        ) : (
          <ul className="mt-6 max-w-[40rem] list-none p-0">
            {achievements.map((item) => (
              <li key={item.id} className="border-t border-line py-4 font-sans text-base leading-relaxed last:border-b md:text-lg">
                {item.description}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="education" aria-label="Education" className="scroll-mt-24 border-t border-line pt-12 md:pt-16">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Profile</p>
        <h2 className="mt-3 font-display text-[clamp(1.75rem,4vw,2.5rem)] font-medium tracking-[-0.03em]">Education</h2>
        <EntryList entries={educationToTimeline(education)} emptyLabel="Education will be added here." headingLevel="h3" />
      </section>

      <section aria-label="Contact" className="scroll-mt-24 border-t border-line pt-12 md:pt-16">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Contact</p>
        <h2 className="mt-3 font-display text-[clamp(1.75rem,4vw,2.5rem)] font-medium tracking-[-0.03em]">{contact.title}</h2>
        <p className="mt-6 max-w-[38rem] font-sans text-base leading-relaxed md:text-lg">{contact.line}</p>
        <p className="mt-4 max-w-[38rem] font-sans text-[15px] leading-relaxed text-muted">{contact.note}</p>
        <DefinitionList items={contactItems(contact)} />
      </section>
    </Container>
  );
}

function EducationLine({ entries }: { entries: readonly EducationEntry[] }) {
  const entry = entries[0];
  if (!entry) {
    return null;
  }

  return (
    <p className="mt-5 max-w-[38rem] font-sans text-sm leading-relaxed text-ink">
      <span className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase">Education</span>
      <span className="mt-1 block">
        {entry.institution}
        <span className="text-muted"> · </span>
        {entry.credential}
      </span>
    </p>
  );
}
