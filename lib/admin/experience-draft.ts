import { slugFromTitle } from "@/lib/admin/project-draft";

export type ExperienceStatus = "draft" | "published";

export type ExperienceDraftInput = {
  organisation: string;
  role: string;
  employmentType: string;
  startDate: string;
  endDate: string;
  description: string;
  responsibilities: string;
  achievements: string;
  technologies: string;
  displayOrder: string;
  status: string;
};

export type ExperienceDraft = {
  organisation: string;
  role: string;
  employmentType: string | null;
  startDate: string;
  endDate: string | null;
  description: string | null;
  responsibilities: string[];
  achievements: string[];
  technologies: string[];
  displayOrder: number;
  status: ExperienceStatus;
};

export type ExperienceWrite = {
  id: string;
  organisation: string;
  role: string;
  employment_type: string | null;
  start_date: string;
  end_date: string | null;
  description: string | null;
  responsibilities: string[];
  achievements: string[];
  technologies: string[];
  status: ExperienceStatus;
  display_order: number;
};

/** Stable id for a new row. Existing rows keep their id when edited. */
export function experienceRecordId(organisation: string, role: string): string | null {
  const id = slugFromTitle(`${organisation} ${role}`);
  return id && id !== "new" ? id : null;
}

export function parseExperienceDraft(input: ExperienceDraftInput): { ok: true; value: ExperienceDraft } | { ok: false; error: string } {
  const organisation = required(input.organisation, "Add an organization.");
  if (!organisation.ok) return organisation;
  const role = required(input.role, "Add a role.");
  if (!role.ok) return role;
  const startDate = required(input.startDate, "Add a start date.");
  if (!startDate.ok) return startDate;
  const displayOrder = wholeNumber(input.displayOrder);
  if (!displayOrder.ok) return displayOrder;
  if (input.status !== "draft" && input.status !== "published") {
    return { ok: false, error: "Choose draft or published." };
  }
  if (!experienceRecordId(organisation.value, role.value)) {
    return { ok: false, error: "Use an organization and role made of letters or numbers." };
  }

  return {
    ok: true,
    value: {
      organisation: organisation.value,
      role: role.value,
      employmentType: optional(input.employmentType),
      startDate: startDate.value,
      endDate: optional(input.endDate),
      description: optional(input.description),
      responsibilities: lines(input.responsibilities),
      achievements: lines(input.achievements),
      technologies: lines(input.technologies),
      displayOrder: displayOrder.value,
      status: input.status,
    },
  };
}

export function experienceWrite(id: string, draft: ExperienceDraft): ExperienceWrite {
  return {
    id,
    organisation: draft.organisation,
    role: draft.role,
    employment_type: draft.employmentType,
    start_date: draft.startDate,
    end_date: draft.endDate,
    description: draft.description,
    responsibilities: draft.responsibilities,
    achievements: draft.achievements,
    technologies: draft.technologies,
    status: draft.status,
    display_order: draft.displayOrder,
  };
}

function required(value: string, error: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = value.trim();
  return trimmed ? { ok: true, value: trimmed } : { ok: false, error };
}

function optional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function lines(value: string): string[] {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

function wholeNumber(value: string): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = value.trim();

  if (!/^-?\d+$/.test(trimmed)) {
    return { ok: false, error: "Use a whole number for display order." };
  }

  return { ok: true, value: Number(trimmed) };
}
