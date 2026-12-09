import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { EntryList } from "@/components/ui/EntryList";
import { leadershipToTimeline } from "@/lib/content/format";
import { getPortfolio } from "@/lib/content/repository";

export const metadata: Metadata = {
  title: "Leadership",
  description: "Institute roles with SilverScreen, IIT Bombay.",
};

export default async function LeadershipPage() {
  const leadership = await getPortfolio().getLeadership();

  return (
    <Container className="pb-4">
      <PageHeader kicker="Leadership" title="Leadership" />
      <EntryList
        entries={leadershipToTimeline(leadership)}
        emptyLabel="Leadership will be added here."
      />
    </Container>
  );
}
