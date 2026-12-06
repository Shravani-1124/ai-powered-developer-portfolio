import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { EntryList } from "@/components/ui/EntryList";
import { education } from "@/lib/content/placeholders";

export const metadata: Metadata = {
  title: "Education",
  description: "Education page. Credentials and institutions are placeholders.",
};

export default function EducationPage() {
  return (
    <Container className="pb-4">
      <PageHeader kicker="Education" title="Education" />
      <EntryList entries={education} emptyLabel="Education placeholder." />
    </Container>
  );
}
