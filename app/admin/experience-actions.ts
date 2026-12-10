"use server";

import { redirect } from "next/navigation";
import { parseExperienceDraft } from "@/lib/admin/experience-draft";
import { deleteAdminExperience, saveAdminExperience } from "@/lib/admin/experience";

export type ExperienceSaveState = {
  error: string;
  message: string;
};

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function saveExperience(_state: ExperienceSaveState, formData: FormData): Promise<ExperienceSaveState> {
  const parsed = parseExperienceDraft({
    organisation: field(formData, "organisation"),
    role: field(formData, "role"),
    employmentType: field(formData, "employmentType"),
    startDate: field(formData, "startDate"),
    endDate: field(formData, "endDate"),
    description: field(formData, "description"),
    responsibilities: field(formData, "responsibilities"),
    achievements: field(formData, "achievements"),
    technologies: field(formData, "technologies"),
    displayOrder: field(formData, "displayOrder"),
    status: field(formData, "status"),
  });

  if (!parsed.ok) {
    return { error: parsed.error, message: "" };
  }

  const existingId = field(formData, "id") || null;
  const saved = await saveAdminExperience(parsed.value, existingId);

  if (!saved.ok) {
    return { error: saved.error, message: "" };
  }

  if (!existingId) {
    redirect(`/admin/experience/${saved.id}`);
  }

  return { error: "", message: "Experience saved. The public page shows it when it is published." };
}

export async function removeExperience(formData: FormData): Promise<void> {
  const id = field(formData, "id");
  const removed = await deleteAdminExperience(id);

  if (!removed.ok) {
    redirect(`/admin/experience/${id}?error=delete`);
  }

  redirect("/admin/experience");
}
