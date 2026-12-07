import Image from "next/image";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { projectLinks, projectMeta } from "@/lib/content/format";
import type { ContentImage, Project } from "@/lib/content/types";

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

function ProjectFigure({ image }: { image?: ContentImage }) {
  if (image?.src) {
    return (
      <figure className="mt-10">
        <div className="relative min-h-48 border border-line bg-paper-deep md:min-h-72">
          <Image
            src={image.src}
            alt={image.alt}
            fill
            className="object-cover"
            sizes="(min-width: 1080px) 936px, 100vw"
          />
        </div>
      </figure>
    );
  }

  return (
    <figure className="mt-10">
      <div aria-hidden="true" className="min-h-48 border border-line bg-paper-deep md:min-h-72" />
      <figcaption className="mt-2 font-mono text-xs tracking-[0.04em] text-muted">
        {image?.alt ?? "Image to be added"}
      </figcaption>
    </figure>
  );
}

export function ProjectDetail({ project }: ProjectDetailProps) {
  const links = projectLinks(project);
  const figures = project.images.length > 0 ? project.images : [undefined];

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
      {figures.map((image, index) => (
        <ProjectFigure key={image?.id ?? `placeholder-${index}`} image={image} />
      ))}
      {project.stack.length > 0 ? (
        <ul className="mt-6 flex list-none flex-wrap gap-2 p-0" aria-label="Technology stack">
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
      {links.length > 0 ? (
        <ul className="mt-8 flex list-none flex-wrap gap-x-8 gap-y-3 p-0">
          {links.map((link) => (
            <li key={link.id}>
              {link.href ? (
                <a
                  href={link.href}
                  className="inline-flex min-h-11 items-center border-b border-accent pb-px font-sans text-base text-accent-soft transition-colors duration-200 hover:text-ink"
                  rel={link.href.startsWith("http") ? "noreferrer" : undefined}
                >
                  {link.label}
                </a>
              ) : (
                <span className="inline-flex min-h-11 items-center font-sans text-base text-muted">
                  {link.label} · link to be added
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
