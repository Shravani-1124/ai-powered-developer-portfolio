"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { AdminExperienceSummary } from "@/lib/admin/experience";

const filters = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
] as const;

type StatusFilter = (typeof filters)[number]["value"];

export function ExperienceList({ entries }: { entries: AdminExperienceSummary[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const visible = useMemo(() => filterEntries(entries, query, status), [entries, query, status]);

  return (
    <div>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label className="block min-w-0">
            <span className="font-sans text-sm text-muted">Search</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Organization, role, or description"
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
          href="/admin/experience/new"
          className="inline-flex min-h-11 shrink-0 items-center justify-center border border-accent px-5 font-sans text-base text-accent-soft transition-colors duration-200 hover:text-ink"
        >
          New Experience
        </Link>
      </div>
      {entries.length === 0 ? (
        <p className="mt-12 font-sans text-lg text-muted">No experience yet.</p>
      ) : visible.length === 0 ? (
        <p className="mt-12 font-sans text-lg text-muted">No experience matches this search.</p>
      ) : (
        <ul className="mt-10 divide-y divide-line border-y border-line">
          {visible.map((entry) => (
            <li key={entry.id}>
              <Link href={`/admin/experience/${entry.id}`} className="block py-5 transition-colors duration-200 hover:text-accent-soft">
                <span className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                  <span className="font-display text-2xl tracking-[-0.02em]">{entry.role}</span>
                  <span className="font-mono text-[11px] tracking-[0.12em] text-muted uppercase">
                    {entry.status} · {entry.displayOrder}
                  </span>
                </span>
                <span className="mt-2 block font-sans text-base text-ink">{entry.organisation}</span>
                <span className="mt-1 block font-sans text-sm text-muted">{dates(entry)}</span>
                {entry.description ? <span className="mt-3 block max-w-2xl font-sans text-sm leading-relaxed text-muted">{entry.description}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function dates(entry: AdminExperienceSummary): string {
  const period = entry.endDate ? `${entry.startDate} – ${entry.endDate}` : entry.startDate;
  return entry.employmentType ? `${period} · ${entry.employmentType}` : period;
}

function filterEntries(entries: AdminExperienceSummary[], query: string, status: StatusFilter): AdminExperienceSummary[] {
  const needle = query.trim().toLowerCase();

  return entries.filter((entry) => {
    if (status !== "all" && entry.status !== status) return false;
    if (!needle) return true;

    const haystack = [entry.organisation, entry.role, entry.employmentType ?? "", entry.description ?? ""].join(" ").toLowerCase();
    return haystack.includes(needle);
  });
}
