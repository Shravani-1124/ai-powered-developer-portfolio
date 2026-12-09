import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/layout/Container";
import { ProjectDetail } from "@/components/ui/ProjectDetail";
import { getPortfolio } from "@/lib/content/repository";

type ProjectPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  const projects = await getPortfolio().getProjects();

  return projects.map((project) => ({ slug: project.slug }));
}

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { slug } = await params;
  const project = await getPortfolio().getProject(slug);

  if (!project) {
    notFound();
  }

  return {
    title: project.title,
    description: project.shortDescription,
  };
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const { slug } = await params;
  const project = await getPortfolio().getProject(slug);

  if (!project) {
    notFound();
  }

  return (
    <Container className="pb-4">
      <ProjectDetail project={project} />
    </Container>
  );
}
