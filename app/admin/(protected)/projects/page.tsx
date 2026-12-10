import type { Metadata } from "next";
import { ProjectList } from "@/components/admin/projects/project-list";
import { listAdminProjects } from "@/lib/admin/projects";

export const instant = false;

export const metadata: Metadata = {
  title: "Projects",
  robots: { index: false, follow: false },
};

export default async function AdminProjectsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const [projects, query] = await Promise.all([listAdminProjects(), searchParams]);

  return (
    <div className="pb-8">
      <header className="mb-12 max-w-2xl">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Projects</p>
        <h1 className="mt-5 font-display text-5xl font-medium tracking-[-0.03em] text-ink md:text-6xl">The work.</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-muted">
          Drafts stay in this list. Published projects appear on the public Projects page.
        </p>
      </header>
      {query.notice === "image" ? (
        <p role="status" className="mb-8 font-sans text-sm leading-relaxed text-ink">
          The project was deleted. Its thumbnail could not be removed from storage.
        </p>
      ) : null}
      <ProjectList projects={projects} />
    </div>
  );
}
