import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteEducation } from "@/components/admin/education/delete-education";
import { EducationForm, type EducationFormValues } from "@/components/admin/education/education-form";
import { getAdminEducation } from "@/lib/admin/education";

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const entry = await getAdminEducation(id);

  return {
    title: entry?.credential ?? "Education",
    robots: { index: false, follow: false },
  };
}

export default async function EditEducationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const entry = await getAdminEducation(id);

  if (!entry) notFound();

  const values: EducationFormValues = {
    id: entry.id,
    institution: entry.institution,
    credential: entry.credential,
    startDate: entry.startDate,
    endDate: entry.endDate ?? "",
    coursework: entry.courseworkText,
    displayOrder: entry.displayOrderText,
    status: entry.status,
  };

  return (
    <div className="pb-8">
      <header className="mb-12 max-w-2xl">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Education</p>
        <h1 className="mt-5 font-display text-5xl font-medium tracking-[-0.03em] text-ink md:text-6xl">{entry.credential}</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-muted">
          <Link href="/admin/education" className="text-accent-soft hover:text-ink">
            Back to education
          </Link>
        </p>
      </header>
      <EducationForm values={values} deleteError={query.error === "delete"} />
      <div className="mt-4">
        <DeleteEducation id={entry.id} title={entry.credential} />
      </div>
    </div>
  );
}
