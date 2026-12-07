import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProjectList } from "@/components/ui/ProjectList";
import { getPortfolio } from "@/lib/content/repository";

export const metadata: Metadata = {
  title: "Projects",
  description: "Full-stack, machine learning and computational physics projects by Sai Shravani.",
};

export default function ProjectsPage() {
  return (
    <Container className="pb-4">
      <PageHeader
        kicker="Projects"
        title="Projects"
        lede="Full-stack applications, machine learning and computational physics."
      />
      <ProjectList projects={getPortfolio().getProjects()} />
    </Container>
  );
}
