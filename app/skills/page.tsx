import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { SkillGroups } from "@/components/ui/SkillGroups";
import { getPortfolio } from "@/lib/content/repository";

export const metadata: Metadata = {
  title: "Skills",
  description: "Programming, frameworks, tools and creative software.",
};

export default async function SkillsPage() {
  const skills = await getPortfolio().getSkills();

  return (
    <Container className="pb-4">
      <PageHeader kicker="Skills" title="Skills" />
      <SkillGroups groups={skills} />
    </Container>
  );
}
