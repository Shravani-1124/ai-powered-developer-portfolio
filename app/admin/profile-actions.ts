"use server";

import { updateTag } from "next/cache";
import { getAdminAccess } from "@/lib/supabase/session";
import { parseProfileDraft, type EducationDraftInput } from "@/lib/admin/profile-draft";
import { saveProfileEditor } from "@/lib/admin/profile";

export type ProfileSaveState = {
  error: string;
  message: string;
};

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function educationFields(formData: FormData): EducationDraftInput[] {
  return formData.getAll("educationId").flatMap((value) => {
    if (typeof value !== "string" || !value) {
      return [];
    }

    return [
      {
        id: value,
        credential: field(formData, `educationCredential:${value}`),
        institution: field(formData, `educationInstitution:${value}`),
        startDate: field(formData, `educationStart:${value}`),
        endDate: field(formData, `educationEnd:${value}`),
      },
    ];
  });
}

export async function saveProfile(_state: ProfileSaveState, formData: FormData): Promise<ProfileSaveState> {
  const parsed = parseProfileDraft({
    name: field(formData, "name"),
    role: field(formData, "role"),
    headline: field(formData, "headline"),
    location: field(formData, "location"),
    introduction: field(formData, "introduction"),
    biography: field(formData, "biography"),
    interests: field(formData, "interests"),
    email: field(formData, "email"),
    githubUrl: field(formData, "githubUrl"),
    linkedinUrl: field(formData, "linkedinUrl"),
    resumeUrl: field(formData, "resumeUrl"),
    education: educationFields(formData),
  });

  if (!parsed.ok) {
    return { error: parsed.error, message: "" };
  }

  try {
    const access = await getAdminAccess();

    if (access !== "admin") {
      return { error: "Could not save the profile.", message: "" };
    }

    await saveProfileEditor(parsed.value);
  } catch {
    return { error: "Could not save the profile.", message: "" };
  }

  updateTag("portfolio");

  return { error: "", message: "Profile saved. Public pages will show this version." };
}
