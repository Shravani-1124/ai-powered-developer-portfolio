import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAdminSectionList } from "@/lib/admin/dashboard";
import { findAdminSection } from "@/lib/admin/sections";

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const { section } = await params;
  const found = findAdminSection(section);

  return {
    title: found?.label ?? "Admin",
    robots: { index: false, follow: false },
  };
}

export default async function AdminSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section: slug } = await params;
  const found = findAdminSection(slug);

  if (!found) {
    notFound();
  }

  const { section, items } = await getAdminSectionList(found.slug);

  return (
    <div className="pb-8">
      <header>
        <p className="font-mono text-xs tracking-[0.08em] text-muted lowercase">Manage</p>
        <h1 className="mt-3 font-display text-4xl font-medium tracking-[-0.03em] md:text-5xl">{section.label}</h1>
        <p className="mt-4 max-w-[36rem] font-sans text-lg leading-relaxed text-muted">
          {items.length} {items.length === 1 ? "record" : "records"} in portfolio order. Creating and editing arrive in the next phase.
        </p>
      </header>
      {items.length === 0 ? (
        <p className="mt-10 font-sans text-muted">No records yet.</p>
      ) : (
        <ul className="mt-8 divide-y divide-line border-y border-line">
          {items.map((item) => (
            <li key={item.id} className="flex items-baseline justify-between gap-6 py-4">
              <span className="min-w-0">
                <span className="block font-display text-xl tracking-[-0.02em]">{item.title}</span>
                {item.detail ? <span className="mt-1 block font-sans text-sm text-muted">{item.detail}</span> : null}
              </span>
              {item.status ? (
                <span className="shrink-0 font-mono text-xs tracking-[0.04em] text-muted lowercase">{item.status}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
