"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { AdminProjectSummary } from "@/lib/admin/projects";

const filters = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
] as const;

type StatusFilter = (typeof filters)[number]["value"];

export function ProjectList({ projects }: { projects: AdminProjectSummary[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const visible = useMemo(() => filterProjects(projects, query, status), [projects, query, status]);

  return (
    <div>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label className="block min-w-0">
            <span className="font-sans text-sm text-muted">Search</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Title, slug, or technology"
              className="mt-2 w-full border border-line bg-paper-deep px-3 py-3 font-sans text-base text-ink outline-none placeholder:text-muted focus:border-accent"
            />
          </label>
          <div className="flex gap-2" role="group" aria-label="Status">
            {filters.map((filter) => (
              <button
                key={filter.value}
                type="button"
                aria-pressed={status === filter.value}
                onClick={() => setStatus(filter.value)}
                className={`min-h-11 border px-3 font-mono text-[11px] tracking-[0.12em] uppercase ${
                  status === filter.value ? "border-accent text-accent-soft" : "border-line text-muted"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>
        <Link
          href="/admin/projects/new"
          className="inline-flex min-h-11 shrink-0 items-center justify-center border border-accent px-5 font-sans text-base text-accent-soft transition-colors duration-200 hover:text-ink"
        >
          New Project
        </Link>
      </div>
      {projects.length === 0 ? (
        <p className="mt-12 font-sans text-lg text-muted">No projects yet.</p>
      ) : visible.length === 0 ? (
        <p className="mt-12 font-sans text-lg text-muted">No projects match this search.</p>
      ) : (
        <ul className="mt-10 divide-y divide-line border-y border-line">
          {visible.map((project) => (
            <li key={project.id}>
              <Link href={`/admin/projects/${project.id}`} className="grid gap-5 py-5 transition-colors duration-200 hover:text-accent-soft sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:items-center">
                <Thumbnail src={project.thumbnailSrc} alt={project.thumbnailAlt} />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                    <span className="font-display text-2xl tracking-[-0.02em]">{project.title}</span>
                    <span className="font-mono text-[11px] tracking-[0.12em] text-muted uppercase">
                      {project.status} · {project.displayOrder}
                    </span>
                  </span>
                  <span className="mt-2 block truncate font-sans text-sm text-muted">{project.slug}</span>
                  {project.stack.length > 0 ? (
                    <span className="mt-3 flex flex-wrap gap-2">
                      {project.stack.map((item) => (
                        <span key={item} className="border border-line px-2 py-1 font-sans text-sm text-ink">
                          {item}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Thumbnail({ src, alt }: { src: string | null; alt: string }) {
  return (
    <span className="relative block h-24 overflow-hidden border border-line bg-paper-deep">
      {src ? (
        // Admin thumbnails may be a public storage URL or a local path already stored on the project.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="h-full w-full object-cover" />
      ) : null}
    </span>
  );
}

function filterProjects(projects: AdminProjectSummary[], query: string, status: StatusFilter): AdminProjectSummary[] {
  const needle = query.trim().toLowerCase();

  return projects.filter((project) => {
    if (status !== "all" && project.status !== status) {
      return false;
    }

    if (!needle) {
      return true;
    }

    const haystack = [project.title, project.slug, ...project.stack].join(" ").toLowerCase();
    return haystack.includes(needle);
  });
}
