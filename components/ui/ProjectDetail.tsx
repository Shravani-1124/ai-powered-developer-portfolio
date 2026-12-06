import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { DefinitionList } from "@/components/ui/DefinitionList";
import type { Project } from "@/lib/content/types";

type ProjectDetailProps = {
  project: Project;
};

export function ProjectDetail({ project }: ProjectDetailProps) {
  return (
    <article>
      <div className="pt-8 md:pt-12">
        <Link
          href="/projects"
          className="inline-flex min-h-11 items-center border-b border-accent pb-px font-sans text-sm text-accent-soft transition-colors duration-200 hover:text-ink md:min-h-0"
        >
          All projects
        </Link>
      </div>
      <PageHeader
        kicker="Project"
        title={project.title}
        meta={project.year}
        className="pt-6 md:pt-8"
      />
      <figure className="mt-10">
        <div aria-hidden="true" className="min-h-48 border border-line bg-paper-deep md:min-h-72" />
        <figcaption className="mt-2 font-mono text-xs tracking-[0.04em] text-muted">
          Image placeholder
        </figcaption>
      </figure>
      {project.tags.length > 0 ? (
        <ul className="mt-6 flex list-none flex-wrap gap-2 p-0" aria-label="Technologies">
          {project.tags.map((tag) => (
            <li
              key={tag.id}
              className="border border-line px-2 py-1 font-mono text-[11px] tracking-[0.04em] text-muted"
            >
              {tag.label}
            </li>
          ))}
        </ul>
      ) : null}
      <DefinitionList
        items={[
          { id: "summary", term: "Summary", detail: project.summary },
          { id: "problem", term: "Problem", detail: project.problem },
          { id: "contribution", term: "Contribution", detail: project.contribution },
          { id: "stack", term: "Stack", detail: project.stack },
          { id: "architecture", term: "Architecture", detail: project.architecture },
          { id: "challenges", term: "Challenges", detail: project.challenges },
          { id: "status", term: "Status", detail: project.status },
          { id: "links", term: "Links", detail: project.links },
        ]}
      />
    </article>
  );
}
