import type { Metadata } from "next";
import Link from "next/link";
import { ExperienceForm, type ExperienceFormValues } from "@/components/admin/experience/experience-form";
import { nextExperienceOrder } from "@/lib/admin/experience";

export const instant = false;

export const metadata: Metadata = {
  title: "New experience",
  robots: { index: false, follow: false },
};

export default async function NewExperiencePage() {
  const order = await nextExperienceOrder();
  const values: ExperienceFormValues = {
    id: "",
    organisation: "",
    role: "",
    employmentType: "",
    startDate: "",
    endDate: "",
    description: "",
    responsibilities: "",
    achievements: "",
    technologies: "",
    displayOrder: String(order),
    status: "draft",
  };

  return (
    <div className="pb-8">
      <header className="mb-12 max-w-2xl">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Experience</p>
        <h1 className="mt-5 font-display text-5xl font-medium tracking-[-0.03em] text-ink md:text-6xl">New experience.</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-muted">
          <Link href="/admin/experience" className="text-accent-soft hover:text-ink">
            Back to experience
          </Link>
        </p>
      </header>
      <ExperienceForm values={values} />
    </div>
  );
}
