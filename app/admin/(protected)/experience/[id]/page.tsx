import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteExperience } from "@/components/admin/experience/delete-experience";
import { ExperienceForm, type ExperienceFormValues } from "@/components/admin/experience/experience-form";
import { getAdminExperience } from "@/lib/admin/experience";

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const entry = await getAdminExperience(id);

  return {
    title: entry?.role ?? "Experience",
    robots: { index: false, follow: false },
  };
}

export default async function EditExperiencePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const entry = await getAdminExperience(id);

  if (!entry) {
    notFound();
  }

  const values: ExperienceFormValues = {
    id: entry.id,
    organisation: entry.organisation,
    role: entry.role,
    employmentType: entry.employmentType ?? "",
    startDate: entry.startDate,
    endDate: entry.endDate ?? "",
    description: entry.description ?? "",
    responsibilities: entry.responsibilities,
    achievements: entry.achievements,
    technologies: entry.technologies,
    displayOrder: entry.displayOrderText,
    status: entry.status,
  };

  return (
    <div className="pb-8">
      <header className="mb-12 max-w-2xl">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Experience</p>
        <h1 className="mt-5 font-display text-5xl font-medium tracking-[-0.03em] text-ink md:text-6xl">{entry.role}</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-muted">
          <Link href="/admin/experience" className="text-accent-soft hover:text-ink">
            Back to experience
          </Link>
        </p>
      </header>
      <ExperienceForm values={values} deleteError={query.error === "delete"} />
      <div className="mt-4">
        <DeleteExperience id={entry.id} title={entry.role} />
      </div>
    </div>
  );
}
