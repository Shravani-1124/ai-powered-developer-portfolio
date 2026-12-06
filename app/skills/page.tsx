import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { SkillGroups } from "@/components/ui/SkillGroups";
import { skills } from "@/lib/content/placeholders";

export const metadata: Metadata = {
  title: "Skills",
  description: "Skills page. Skill names are placeholders.",
};

export default function SkillsPage() {
  return (
    <Container className="pb-4">
      <PageHeader kicker="Skills" title="Skills" />
      <SkillGroups groups={skills} />
    </Container>
  );
}
