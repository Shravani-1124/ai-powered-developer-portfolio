"use server";

import { redirect } from "next/navigation";
import { parseProjectDraft } from "@/lib/admin/project-draft";
import { deleteAdminProject, saveAdminProject } from "@/lib/admin/projects";

export type ProjectSaveState = {
  error: string;
  message: string;
};

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function saveProject(_state: ProjectSaveState, formData: FormData): Promise<ProjectSaveState> {
  const parsed = parseProjectDraft({
    title: field(formData, "title"),
    slug: field(formData, "slug"),
    subtitle: field(formData, "subtitle"),
    category: field(formData, "category"),
    shortDescription: field(formData, "shortDescription"),
    overview: field(formData, "overview"),
    stack: field(formData, "stack"),
    githubUrl: field(formData, "githubUrl"),
    liveUrl: field(formData, "liveUrl"),
    docsUrl: field(formData, "docsUrl"),
    displayOrder: field(formData, "displayOrder"),
    status: field(formData, "status"),
  });

  if (!parsed.ok) {
    return { error: parsed.error, message: "" };
  }

  const existingId = field(formData, "id") || null;
  const saved = await saveAdminProject(parsed.value, existingId);

  if (!saved.ok) {
    return { error: saved.error, message: "" };
  }

  if (!existingId) {
    redirect(`/admin/projects/${saved.id}`);
  }

  return { error: "", message: "Project saved. Public pages will show it when it is published." };
}

export async function removeProject(formData: FormData): Promise<void> {
  const id = field(formData, "id");
  const removed = await deleteAdminProject(id);

  if (!removed.ok) {
    redirect(`/admin/projects/${id}?error=delete`);
  }

  redirect("/admin/projects");
}
