import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { EntryList } from "@/components/ui/EntryList";
import { experience } from "@/lib/content/placeholders";

export const metadata: Metadata = {
  title: "Experience",
  description: "Experience page. Roles and organizations are placeholders.",
};

export default function ExperiencePage() {
  return (
    <Container className="pb-4">
      <PageHeader kicker="Experience" title="Experience" />
      <EntryList entries={experience} emptyLabel="Experience placeholder." />
    </Container>
  );
}
