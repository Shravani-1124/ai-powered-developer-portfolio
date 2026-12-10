import type { Metadata } from "next";
import { ExperienceList } from "@/components/admin/experience/experience-list";
import { listAdminExperience } from "@/lib/admin/experience";

export const instant = false;

export const metadata: Metadata = {
  title: "Experience",
  robots: { index: false, follow: false },
};

export default async function AdminExperiencePage() {
  const entries = await listAdminExperience();

  return (
    <div className="pb-8">
      <header className="mb-12 max-w-2xl">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Experience</p>
        <h1 className="mt-5 font-display text-5xl font-medium tracking-[-0.03em] text-ink md:text-6xl">Where you worked.</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-muted">
          Drafts stay in this list. Published roles appear on the public Experience page.
        </p>
      </header>
      <ExperienceList entries={entries} />
    </div>
  );
}
