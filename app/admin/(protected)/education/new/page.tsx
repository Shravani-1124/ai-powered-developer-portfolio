import type { Metadata } from "next";
import Link from "next/link";
import { EducationForm, type EducationFormValues } from "@/components/admin/education/education-form";
import { nextEducationOrder } from "@/lib/admin/education";

export const instant = false;

export const metadata: Metadata = {
  title: "New education",
  robots: { index: false, follow: false },
};

export default async function NewEducationPage() {
  const order = await nextEducationOrder();
  const values: EducationFormValues = {
    id: "",
    institution: "",
    credential: "",
    startDate: "",
    endDate: "",
    coursework: "",
    displayOrder: String(order),
    status: "draft",
  };

  return (
    <div className="pb-8">
      <header className="mb-12 max-w-2xl">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Education</p>
        <h1 className="mt-5 font-display text-5xl font-medium tracking-[-0.03em] text-ink md:text-6xl">New education.</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-muted">
          <Link href="/admin/education" className="text-accent-soft hover:text-ink">
            Back to education
          </Link>
        </p>
      </header>
      <EducationForm values={values} />
    </div>
  );
}
