import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteProject } from "@/components/admin/projects/delete-project";
import { ProjectForm, type ProjectFormValues } from "@/components/admin/projects/project-form";
import { getAdminProject } from "@/lib/admin/projects";

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const project = await getAdminProject(id);

  return {
    title: project?.title ?? "Project",
    robots: { index: false, follow: false },
  };
}

export default async function EditProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const project = await getAdminProject(id);

  if (!project) {
    notFound();
  }

  const values: ProjectFormValues = {
    id: project.id,
    title: project.title,
    slug: project.slug,
    subtitle: project.subtitle,
    category: project.category,
    shortDescription: project.shortDescription,
    overview: project.overview,
    stack: project.stack,
    githubUrl: project.githubUrl,
    liveUrl: project.liveUrl,
    docsUrl: project.docsUrl,
    displayOrder: project.displayOrder,
    status: project.status,
    thumbnailSrc: project.thumbnailSrc,
    thumbnailAlt: project.thumbnailAlt,
  };

  return (
    <div className="pb-8">
      <header className="mb-12 max-w-2xl">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Projects</p>
        <h1 className="mt-5 font-display text-5xl font-medium tracking-[-0.03em] text-ink md:text-6xl">{project.title}</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-muted">
          <Link href="/admin/projects" className="text-accent-soft hover:text-ink">
            Back to projects
          </Link>
        </p>
      </header>
      <ProjectForm values={values} preserveCaseStudy deleteError={query.error === "delete"} />
      <div className="mt-4">
        <DeleteProject id={project.id} title={project.title} />
      </div>
    </div>
  );
}
