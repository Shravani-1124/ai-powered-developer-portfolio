import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { EntryList } from "@/components/ui/EntryList";
import { educationToTimeline } from "@/lib/content/format";
import { getPortfolio } from "@/lib/content/repository";

export const metadata: Metadata = {
  title: "Education",
  description: "B.Tech. in Engineering Physics at IIT Bombay.",
};

export default async function EducationPage() {
  const education = await getPortfolio().getEducation();

  return (
    <Container className="pb-4">
      <PageHeader kicker="Education" title="Education" />
      <EntryList
        entries={educationToTimeline(education)}
        emptyLabel="Education will be added here."
      />
    </Container>
  );
}
