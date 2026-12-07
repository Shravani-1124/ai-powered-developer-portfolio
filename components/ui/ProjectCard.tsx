import Image from "next/image";
import Link from "next/link";
import { ProjectLinks } from "@/components/ui/ProjectLinks";
import { projectLinks, projectMeta } from "@/lib/content/format";
import type { Project } from "@/lib/content/types";

type ProjectCardProps = {
  project: Project;
  index: number;
};

function formatIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export function ProjectCard({ project, index }: ProjectCardProps) {
  const image = project.images.find((item) => item.src);
  const links = projectLinks(project);

  return (
    <article className="border-t border-line py-7">
      <Link
        href={`/projects/${project.slug}`}
        aria-labelledby={`project-card-${project.slug}`}
        className="group grid gap-4 transition-colors duration-200 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:items-end md:gap-8"
      >
        <span aria-hidden="true" className="relative block min-h-40 overflow-hidden border border-line bg-paper-deep md:min-h-56">
          {image?.src ? (
            <Image src={image.src} alt="" fill className="object-cover" sizes="(min-width: 768px) 40vw, 100vw" />
          ) : null}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="font-mono text-xs tracking-[0.04em] text-muted">
            <span aria-hidden="true">{formatIndex(index)} · </span>
            {projectMeta(project)}
          </span>
          <span
            id={`project-card-${project.slug}`}
            className="mt-2 font-display text-[1.75rem] leading-tight transition-colors duration-200 group-hover:text-accent-soft"
          >
            {project.title}
          </span>
          <span className="mt-2 font-sans text-[15px] leading-relaxed text-ink">{project.subtitle}</span>
          <span className="mt-2 font-sans text-[15px] leading-relaxed text-muted">{project.shortDescription}</span>
          {project.stack.length > 0 ? (
            <span className="mt-4 flex flex-wrap gap-2">
              {project.stack.map((item) => (
                <span
                  key={item}
                  className="border border-line px-2 py-1 font-mono text-[11px] tracking-[0.04em] text-muted"
                >
                  {item}
                </span>
              ))}
            </span>
          ) : null}
        </span>
      </Link>
      {links.length > 0 ? (
        <div className="mt-4 md:grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:gap-8">
          <div className="hidden md:block" aria-hidden="true" />
          <ProjectLinks links={links} />
        </div>
      ) : null}
    </article>
  );
}
