import type { Metadata } from "next";
import { EducationList } from "@/components/admin/education/education-list";
import { listAdminEducation } from "@/lib/admin/education";

export const instant = false;

export const metadata: Metadata = {
  title: "Education",
  robots: { index: false, follow: false },
};

export default async function AdminEducationPage() {
  const entries = await listAdminEducation();

  return (
    <div className="pb-8">
      <header className="mb-12 max-w-2xl">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Education</p>
        <h1 className="mt-5 font-display text-5xl font-medium tracking-[-0.03em] text-ink md:text-6xl">What you studied.</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-muted">
          Drafts stay in this list. Published records appear on the public Education page.
        </p>
      </header>
      <EducationList entries={entries} />
    </div>
  );
}
