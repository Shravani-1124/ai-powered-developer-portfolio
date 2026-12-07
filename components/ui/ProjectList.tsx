import type { Project } from "@/lib/content/types";
import { ProjectCard } from "@/components/ui/ProjectCard";

type ProjectListProps = {
  projects: readonly Project[];
};

export function ProjectList({ projects }: ProjectListProps) {
  if (projects.length === 0) {
    return <p className="mt-6 font-sans text-lg text-muted">Projects will be added here.</p>;
  }

  return (
    <div className="mt-4 border-b border-line">
      {projects.map((project, index) => (
        <ProjectCard key={project.slug} project={project} index={index} />
      ))}
    </div>
  );
}
