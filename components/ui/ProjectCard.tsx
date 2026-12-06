import Link from "next/link";
import type { ProjectSummary } from "@/lib/content/types";

type ProjectCardProps = {
  project: ProjectSummary;
  index: number;
};

function formatIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export function ProjectCard({ project, index }: ProjectCardProps) {
  return (
    <Link
      href={`/projects/${project.slug}`}
      aria-labelledby={`project-card-${project.slug}`}
      className="group grid gap-4 border-t border-line py-7 transition-colors duration-200 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:items-end md:gap-8"
    >
      <span aria-hidden="true" className="block min-h-40 border border-line bg-paper-deep md:min-h-56" />
      <span className="flex min-w-0 flex-col">
        <span className="font-mono text-xs tracking-[0.04em] text-muted">
          <span aria-hidden="true">{formatIndex(index)} · </span>
          {project.year}
        </span>
        <span
          id={`project-card-${project.slug}`}
          className="mt-2 font-display text-[1.75rem] leading-tight transition-colors duration-200 group-hover:text-accent-soft"
        >
          {project.title}
        </span>
        <span className="mt-2 font-sans text-[15px] leading-relaxed text-muted">{project.summary}</span>
        {project.tags.length > 0 ? (
          <span className="mt-4 flex flex-wrap gap-2">
            {project.tags.map((tag) => (
              <span
                key={tag.id}
                className="border border-line px-2 py-1 font-mono text-[11px] tracking-[0.04em] text-muted"
              >
                {tag.label}
              </span>
            ))}
          </span>
        ) : null}
        <span className="mt-4 font-sans text-sm text-accent-soft underline decoration-accent underline-offset-4">
          {project.links}
        </span>
      </span>
    </Link>
  );
}
