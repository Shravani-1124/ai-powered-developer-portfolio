import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProjectLinks } from "@/components/ui/ProjectLinks";
import { projectLinks, projectMeta } from "@/lib/content/format";
import type { Project } from "@/lib/content/types";

type ProjectDetailProps = {
  project: Project;
};

function ItemList({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-4 max-w-[40rem] list-none p-0">
      {items.map((item) => (
        <li key={item} className="border-t border-line py-3 font-sans text-[15px] leading-relaxed last:border-b">
          {item}
        </li>
      ))}
    </ul>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <h2 className="mt-12 font-mono text-xs font-normal tracking-[0.08em] text-muted lowercase">{children}</h2>;
}

export function ProjectDetail({ project }: ProjectDetailProps) {
  const links = projectLinks(project);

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
        kicker={project.category}
        title={project.title}
        meta={projectMeta(project)}
        lede={project.subtitle}
        className="pt-6 md:pt-8"
      />
      {project.stack.length > 0 ? (
        <ul className="mt-8 flex list-none flex-wrap gap-2 p-0" aria-label="Technology stack">
          {project.stack.map((item) => (
            <li key={item} className="border border-line px-2 py-1 font-mono text-[11px] tracking-[0.04em] text-muted">
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-8 max-w-[40rem] space-y-4">
        {project.overview.map((paragraph) => (
          <p key={paragraph} className="font-sans text-lg leading-relaxed">
            {paragraph}
          </p>
        ))}
      </div>
      {project.problem ? (
        <>
          <SectionTitle>Problem</SectionTitle>
          <p className="mt-4 max-w-[40rem] font-sans text-[15px] leading-relaxed text-muted">{project.problem}</p>
        </>
      ) : null}
      {project.solution ? (
        <>
          <SectionTitle>Solution</SectionTitle>
          <p className="mt-4 max-w-[40rem] font-sans text-[15px] leading-relaxed text-muted">{project.solution}</p>
        </>
      ) : null}
      {project.features.length > 0 ? (
        <>
          <SectionTitle>{project.featuresLabel}</SectionTitle>
          <ItemList items={project.features} />
        </>
      ) : null}
      {project.indicators && project.indicators.length > 0 ? (
        <>
          <SectionTitle>Financial indicators</SectionTitle>
          <ItemList items={project.indicators} />
        </>
      ) : null}
      {project.challenges && project.challenges.length > 0 ? (
        <>
          <SectionTitle>Challenges</SectionTitle>
          <ItemList items={project.challenges} />
        </>
      ) : null}
      {project.learnings.length > 0 ? (
        <>
          <SectionTitle>{project.learningsLabel}</SectionTitle>
          {project.learnings.length === 1 ? (
            <p className="mt-4 max-w-[40rem] font-sans text-[15px] leading-relaxed text-muted">{project.learnings[0]}</p>
          ) : (
            <ItemList items={project.learnings} />
          )}
        </>
      ) : null}
      {project.progressNote ? (
        <p className="mt-8 font-mono text-xs tracking-[0.04em] text-muted">Status · {project.progressNote}</p>
      ) : null}
      <ProjectLinks links={links} className="mt-8" />
    </article>
  );
}
