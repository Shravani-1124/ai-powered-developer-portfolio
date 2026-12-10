"use server";

import { redirect } from "next/navigation";
import { parseEducationRecord } from "@/lib/admin/education-draft";
import { deleteAdminEducation, saveAdminEducation } from "@/lib/admin/education";

export type EducationSaveState = {
  error: string;
  message: string;
};

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function saveEducation(_state: EducationSaveState, formData: FormData): Promise<EducationSaveState> {
  const parsed = parseEducationRecord({
    institution: field(formData, "institution"),
    credential: field(formData, "credential"),
    startDate: field(formData, "startDate"),
    endDate: field(formData, "endDate"),
    coursework: field(formData, "coursework"),
    displayOrder: field(formData, "displayOrder"),
    status: field(formData, "status"),
  });

  if (!parsed.ok) {
    return { error: parsed.error, message: "" };
  }

  const existingId = field(formData, "id") || null;
  const saved = await saveAdminEducation(parsed.value, existingId);

  if (!saved.ok) {
    return { error: saved.error, message: "" };
  }

  if (!existingId) {
    redirect(`/admin/education/${saved.id}`);
  }

  return { error: "", message: "Education saved. The public page shows it when it is published." };
}

export async function removeEducation(formData: FormData): Promise<void> {
  const id = field(formData, "id");
  const removed = await deleteAdminEducation(id);

  if (!removed.ok) {
    redirect(`/admin/education/${id}?error=delete`);
  }

  redirect("/admin/education");
}
