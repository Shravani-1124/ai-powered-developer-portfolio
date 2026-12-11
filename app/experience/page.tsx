import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { EntryList } from "@/components/ui/EntryList";
import { TextLinks } from "@/components/ui/TextLinks";
import { experienceToTimeline } from "@/lib/content/format";
import { getPortfolio } from "@/lib/content/repository";

export const metadata: Metadata = {
  title: "Experience",
  description: "AI Engineer Intern at TuriLabs.",
};

export default async function ExperiencePage() {
  const experience = await getPortfolio().getExperience();

  return (
    <Container className="pb-4">
      <PageHeader kicker="Experience" title="Experience" />
      <EntryList
        entries={experienceToTimeline(experience)}
        emptyLabel="Experience will be added here."
      />
      <TextLinks items={[{ href: "/#leadership", label: "Leadership" }]} />
    </Container>
  );
}
