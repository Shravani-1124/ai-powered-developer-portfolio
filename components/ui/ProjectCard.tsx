import Link from "next/link";
import { ProjectLinks } from "@/components/ui/ProjectLinks";
import { projectLinks } from "@/lib/content/format";
import type { Project } from "@/lib/content/types";

type ProjectCardProps = {
  project: Project;
  index: number;
};

function formatIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function projectWhen(project: Project): string {
  if (project.startDate && project.endDate) {
    return `${project.startDate} – ${project.endDate}`;
  }

  return project.startDate ?? project.endDate ?? project.cardMeta ?? project.progressNote ?? "";
}

export function ProjectCard({ project, index }: ProjectCardProps) {
  const links = projectLinks(project);
  const when = projectWhen(project);
  const meta = [formatIndex(index), project.category, when].filter(Boolean).join(" · ");

  return (
    <article className="border-t border-line py-8 md:py-10">
      <p className="font-mono text-xs tracking-[0.04em] text-muted">{meta}</p>
      <Link
        href={`/projects/${project.slug}`}
        className="mt-3 block font-display text-[1.75rem] leading-tight tracking-[-0.02em] text-ink transition-colors duration-200 hover:text-accent-soft"
      >
        {project.title}
      </Link>
      <p className="mt-3 font-sans text-[15px] leading-relaxed text-ink">{project.subtitle}</p>
      <p className="mt-3 max-w-[40rem] font-sans text-[15px] leading-relaxed text-muted">{project.shortDescription}</p>
      {project.stack.length > 0 ? (
        <ul className="mt-5 flex list-none flex-wrap gap-2 p-0" aria-label="Technologies">
          {project.stack.map((item) => (
            <li key={item} className="border border-line px-2 py-1 font-mono text-[11px] tracking-[0.04em] text-muted">
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      <ProjectLinks links={links} className="mt-5" />
    </article>
  );
}
