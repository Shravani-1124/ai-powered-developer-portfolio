import { updateTag } from "next/cache";
import { educationRecordId, educationWrite, type EducationRecordDraft, type EducationStatus } from "@/lib/admin/education-draft";
import { createSessionClient, getAdminAccess } from "@/lib/supabase/session";

export type AdminEducationSummary = {
  id: string;
  institution: string;
  credential: string;
  startDate: string;
  endDate: string | null;
  coursework: string[];
  status: EducationStatus;
  displayOrder: number;
};

export type AdminEducationRecord = AdminEducationSummary & {
  courseworkText: string;
  displayOrderText: string;
};

type QueryError = { message: string; code?: string } | null;
type QueryResult = { data: unknown; error: QueryError };

type EducationClient = {
  from(table: "education"): {
    select(columns: string): {
      order(column: string, options: { ascending: boolean }): Promise<QueryResult>;
      eq(column: string, value: string): {
        maybeSingle(): Promise<QueryResult>;
      };
    };
    insert(values: Record<string, unknown>): {
      select(columns: string): {
        maybeSingle(): Promise<QueryResult>;
      };
    };
    update(values: Record<string, unknown>): {
      eq(column: string, value: string): {
        select(columns: string): {
          maybeSingle(): Promise<QueryResult>;
        };
      };
    };
    delete(): {
      eq(column: string, value: string): Promise<QueryResult>;
    };
  };
};

const columns = "id, institution, credential, start_date, end_date, coursework, status, display_order";

const SAVE_FAILED = "Could not save the education record.";
const DELETE_FAILED = "Could not delete the education record.";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function nullable(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function logFailure(error: QueryError) {
  const message = (error?.message ?? "Request failed").replace(/https?:\/\/\S+/g, "[url]").slice(0, 180);
  console.error("[education] request failed", { code: error?.code ?? "unknown", message });
}

async function educationClient(): Promise<EducationClient> {
  const client: unknown = await createSessionClient();
  return client as EducationClient;
}

async function requireAdmin(): Promise<string | null> {
  try {
    const access = await getAdminAccess();
    return access === "admin" ? null : SAVE_FAILED;
  } catch {
    return SAVE_FAILED;
  }
}

function statusOf(value: unknown): EducationStatus | null {
  return value === "published" || value === "draft" ? value : null;
}

function summary(record: Record<string, unknown>): AdminEducationSummary | null {
  const id = text(record.id);
  const status = statusOf(record.status);
  if (!id || !status) return null;

  return {
    id,
    institution: text(record.institution),
    credential: text(record.credential),
    startDate: text(record.start_date),
    endDate: nullable(record.end_date),
    coursework: textList(record.coursework),
    status,
    displayOrder: typeof record.display_order === "number" ? record.display_order : 0,
  };
}

export async function listAdminEducation(): Promise<AdminEducationSummary[]> {
  const supabase = await educationClient();
  const { data, error } = await supabase.from("education").select(columns).order("display_order", { ascending: true });

  if (error || !Array.isArray(data)) {
    throw new Error("Could not read education.");
  }

  return data.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = summary(row as Record<string, unknown>);
    return item ? [item] : [];
  });
}

export async function getAdminEducation(id: string): Promise<AdminEducationRecord | null> {
  const supabase = await educationClient();
  const { data, error } = await supabase.from("education").select(columns).eq("id", id).maybeSingle();

  if (error) throw new Error("Could not read the education record.");
  if (!data || typeof data !== "object") return null;

  const item = summary(data as Record<string, unknown>);
  if (!item) return null;

  return {
    ...item,
    courseworkText: item.coursework.join("\n"),
    displayOrderText: String(item.displayOrder),
  };
}

export async function nextEducationOrder(): Promise<number> {
  const entries = await listAdminEducation();
  return entries.reduce((highest, entry) => Math.max(highest, entry.displayOrder), 0) + 1;
}

async function idExists(supabase: EducationClient, id: string): Promise<boolean> {
  const { data, error } = await supabase.from("education").select("id").eq("id", id).maybeSingle();
  if (error) {
    logFailure(error);
    throw new Error(SAVE_FAILED);
  }
  return Boolean(data);
}

async function availableId(supabase: EducationClient, base: string): Promise<string | null> {
  if (!(await idExists(supabase, base))) return base;

  for (let suffix = 2; suffix < 20; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!(await idExists(supabase, candidate))) return candidate;
  }

  return null;
}

export async function saveAdminEducation(
  draft: EducationRecordDraft,
  existingId: string | null,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };

  const supabase = await educationClient();
  let id = existingId;

  if (id) {
    const { data, error } = await supabase.from("education").select("id").eq("id", id).maybeSingle();
    if (error || !data) {
      logFailure(error);
      return { ok: false, error: SAVE_FAILED };
    }
  } else {
    const base = educationRecordId(draft.institution);
    if (!base) return { ok: false, error: "Use an institution name made of letters or numbers." };
    id = await availableId(supabase, base);
    if (!id) return { ok: false, error: SAVE_FAILED };
  }

  const write = educationWrite(id, draft) as unknown as Record<string, unknown>;
  const saved = existingId
    ? await supabase.from("education").update(write).eq("id", id).select("id").maybeSingle()
    : await supabase.from("education").insert(write).select("id").maybeSingle();

  if (saved.error || !saved.data) {
    logFailure(saved.error);
    return { ok: false, error: saved.error?.code === "23505" ? "That education record already exists." : SAVE_FAILED };
  }

  updateTag("portfolio");
  return { ok: true, id: text((saved.data as { id?: unknown }).id) || id };
}

export async function deleteAdminEducation(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const access = await getAdminAccess();
    if (access !== "admin") return { ok: false, error: DELETE_FAILED };
  } catch {
    return { ok: false, error: DELETE_FAILED };
  }

  if (!id) return { ok: false, error: DELETE_FAILED };

  const supabase = await educationClient();
  const existing = await supabase.from("education").select("id").eq("id", id).maybeSingle();

  if (existing.error || !existing.data) {
    logFailure(existing.error);
    return { ok: false, error: DELETE_FAILED };
  }

  const removed = await supabase.from("education").delete().eq("id", id);

  if (removed.error) {
    logFailure(removed.error);
    return { ok: false, error: DELETE_FAILED };
  }

  updateTag("portfolio");
  return { ok: true };
}
