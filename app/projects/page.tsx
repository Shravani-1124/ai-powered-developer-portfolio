import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProjectList } from "@/components/ui/ProjectList";
import { getProjects } from "@/lib/content/placeholders";

export const metadata: Metadata = {
  title: "Projects",
  description: "Project list. Titles and summaries are placeholders.",
};

export default function ProjectsPage() {
  return (
    <Container className="pb-4">
      <PageHeader kicker="Projects" title="Projects" lede="Listing introduction placeholder." />
      <ProjectList projects={getProjects()} />
    </Container>
  );
}
