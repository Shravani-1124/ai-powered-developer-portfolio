import { slugFromTitle } from "@/lib/admin/project-draft";

export type EducationStatus = "draft" | "published";

export type EducationRecordInput = {
  institution: string;
  credential: string;
  startDate: string;
  endDate: string;
  coursework: string;
  displayOrder: string;
  status: string;
};

export type EducationRecordDraft = {
  institution: string;
  credential: string;
  startDate: string;
  endDate: string | null;
  coursework: string[];
  displayOrder: number;
  status: EducationStatus;
};

export type EducationWrite = {
  id: string;
  institution: string;
  credential: string;
  start_date: string;
  end_date: string | null;
  coursework: string[];
  status: EducationStatus;
  display_order: number;
};

/** Stable id for a new row. Existing rows keep their id when edited. */
export function educationRecordId(institution: string): string | null {
  const id = slugFromTitle(institution);
  return id && id !== "new" ? id : null;
}

export function parseEducationRecord(input: EducationRecordInput): { ok: true; value: EducationRecordDraft } | { ok: false; error: string } {
  const institution = required(input.institution, "Add an institution.");
  if (!institution.ok) return institution;
  const credential = required(input.credential, "Add a credential.");
  if (!credential.ok) return credential;
  const startDate = required(input.startDate, "Add a start date.");
  if (!startDate.ok) return startDate;
  const displayOrder = wholeNumber(input.displayOrder);
  if (!displayOrder.ok) return displayOrder;
  if (input.status !== "draft" && input.status !== "published") {
    return { ok: false, error: "Choose draft or published." };
  }
  if (!educationRecordId(institution.value)) {
    return { ok: false, error: "Use an institution name made of letters or numbers." };
  }

  return {
    ok: true,
    value: {
      institution: institution.value,
      credential: credential.value,
      startDate: startDate.value,
      endDate: optional(input.endDate),
      coursework: lines(input.coursework),
      displayOrder: displayOrder.value,
      status: input.status,
    },
  };
}

export function educationWrite(id: string, draft: EducationRecordDraft): EducationWrite {
  return {
    id,
    institution: draft.institution,
    credential: draft.credential,
    start_date: draft.startDate,
    end_date: draft.endDate,
    coursework: draft.coursework,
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
