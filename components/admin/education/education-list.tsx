"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { AdminEducationSummary } from "@/lib/admin/education";

const filters = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
] as const;

type StatusFilter = (typeof filters)[number]["value"];

export function EducationList({ entries }: { entries: AdminEducationSummary[] }) {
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
              placeholder="Institution, credential, or coursework"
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
          href="/admin/education/new"
          className="inline-flex min-h-11 shrink-0 items-center justify-center border border-accent px-5 font-sans text-base text-accent-soft transition-colors duration-200 hover:text-ink"
        >
          New Education
        </Link>
      </div>
      {entries.length === 0 ? (
        <p className="mt-12 font-sans text-lg text-muted">No education yet.</p>
      ) : visible.length === 0 ? (
        <p className="mt-12 font-sans text-lg text-muted">No education matches this search.</p>
      ) : (
        <ul className="mt-10 divide-y divide-line border-y border-line">
          {visible.map((entry) => (
            <li key={entry.id}>
              <Link href={`/admin/education/${entry.id}`} className="block py-5 transition-colors duration-200 hover:text-accent-soft">
                <span className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                  <span className="font-display text-2xl tracking-[-0.02em]">{entry.credential}</span>
                  <span className="font-mono text-[11px] tracking-[0.12em] text-muted uppercase">
                    {entry.status} · {entry.displayOrder}
                  </span>
                </span>
                <span className="mt-2 block font-sans text-base text-ink">{entry.institution}</span>
                <span className="mt-1 block font-sans text-sm text-muted">{dates(entry)}</span>
                {entry.coursework.length > 0 ? (
                  <span className="mt-3 flex flex-wrap gap-2">
                    {entry.coursework.map((item) => (
                      <span key={item} className="border border-line px-2 py-1 font-sans text-sm text-ink">
                        {item}
                      </span>
                    ))}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function dates(entry: AdminEducationSummary): string {
  return entry.endDate ? `${entry.startDate} – ${entry.endDate}` : entry.startDate;
}

function filterEntries(entries: AdminEducationSummary[], query: string, status: StatusFilter): AdminEducationSummary[] {
  const needle = query.trim().toLowerCase();

  return entries.filter((entry) => {
    if (status !== "all" && entry.status !== status) return false;
    if (!needle) return true;

    const haystack = [entry.institution, entry.credential, ...entry.coursework].join(" ").toLowerCase();
    return haystack.includes(needle);
  });
}
