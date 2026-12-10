import type { Metadata } from "next";
import Link from "next/link";
import { ProjectForm, type ProjectFormValues } from "@/components/admin/projects/project-form";
import { nextProjectOrder } from "@/lib/admin/projects";

export const instant = false;

export const metadata: Metadata = {
  title: "New project",
  robots: { index: false, follow: false },
};

export default async function NewProjectPage() {
  const order = await nextProjectOrder();
  const values: ProjectFormValues = {
    id: "",
    title: "",
    slug: "",
    subtitle: "",
    category: "",
    shortDescription: "",
    overview: "",
    stack: "",
    githubUrl: "",
    liveUrl: "",
    docsUrl: "",
    displayOrder: String(order),
    status: "draft",
    thumbnailSrc: null,
    thumbnailAlt: "",
  };

  return (
    <div className="pb-8">
      <header className="mb-12 max-w-2xl">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Projects</p>
        <h1 className="mt-5 font-display text-5xl font-medium tracking-[-0.03em] text-ink md:text-6xl">New project.</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-muted">
          <Link href="/admin/projects" className="text-accent-soft hover:text-ink">
            Back to projects
          </Link>
        </p>
      </header>
      <ProjectForm values={values} preserveCaseStudy={false} />
    </div>
  );
}
