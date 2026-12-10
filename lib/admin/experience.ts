import { updateTag } from "next/cache";
import { experienceRecordId, experienceWrite, type ExperienceDraft, type ExperienceStatus } from "@/lib/admin/experience-draft";
import { createSessionClient, getAdminAccess } from "@/lib/supabase/session";

export type AdminExperienceSummary = {
  id: string;
  organisation: string;
  role: string;
  employmentType: string | null;
  startDate: string;
  endDate: string | null;
  description: string | null;
  status: ExperienceStatus;
  displayOrder: number;
};

export type AdminExperienceRecord = AdminExperienceSummary & {
  responsibilities: string;
  achievements: string;
  technologies: string;
  displayOrderText: string;
};

type QueryError = { message: string; code?: string } | null;
type QueryResult = { data: unknown; error: QueryError };

type ExperienceClient = {
  from(table: "experience"): {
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

const columns =
  "id, organisation, role, employment_type, start_date, end_date, description, responsibilities, achievements, technologies, status, display_order";

const SAVE_FAILED = "Could not save the experience.";
const DELETE_FAILED = "Could not delete the experience.";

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
  console.error("[experience] request failed", { code: error?.code ?? "unknown", message });
}

async function experienceClient(): Promise<ExperienceClient> {
  const client: unknown = await createSessionClient();
  return client as ExperienceClient;
}

async function requireAdmin(): Promise<string | null> {
  try {
    const access = await getAdminAccess();
    return access === "admin" ? null : SAVE_FAILED;
  } catch {
    return SAVE_FAILED;
  }
}

function statusOf(value: unknown): ExperienceStatus | null {
  return value === "published" || value === "draft" ? value : null;
}

export async function listAdminExperience(): Promise<AdminExperienceSummary[]> {
  const supabase = await experienceClient();
  const { data, error } = await supabase
    .from("experience")
    .select("id, organisation, role, employment_type, start_date, end_date, description, status, display_order")
    .order("display_order", { ascending: true });

  if (error || !Array.isArray(data)) {
    throw new Error("Could not read experience.");
  }

  return data.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const record = row as Record<string, unknown>;
    const id = text(record.id);
    const status = statusOf(record.status);
    if (!id || !status) return [];

    return [
      {
        id,
        organisation: text(record.organisation),
        role: text(record.role),
        employmentType: nullable(record.employment_type),
        startDate: text(record.start_date),
        endDate: nullable(record.end_date),
        description: nullable(record.description),
        status,
        displayOrder: typeof record.display_order === "number" ? record.display_order : 0,
      },
    ];
  });
}

export async function getAdminExperience(id: string): Promise<AdminExperienceRecord | null> {
  const supabase = await experienceClient();
  const { data, error } = await supabase.from("experience").select(columns).eq("id", id).maybeSingle();

  if (error) {
    throw new Error("Could not read the experience.");
  }

  if (!data || typeof data !== "object") return null;

  const row = data as Record<string, unknown>;
  const status = statusOf(row.status);
  const recordId = text(row.id);
  if (!recordId || !status) return null;

  const order = typeof row.display_order === "number" ? row.display_order : 0;

  return {
    id: recordId,
    organisation: text(row.organisation),
    role: text(row.role),
    employmentType: nullable(row.employment_type),
    startDate: text(row.start_date),
    endDate: nullable(row.end_date),
    description: nullable(row.description),
    responsibilities: textList(row.responsibilities).join("\n"),
    achievements: textList(row.achievements).join("\n"),
    technologies: textList(row.technologies).join("\n"),
    status,
    displayOrder: order,
    displayOrderText: String(order),
  };
}

export async function nextExperienceOrder(): Promise<number> {
  const entries = await listAdminExperience();
  return entries.reduce((highest, entry) => Math.max(highest, entry.displayOrder), 0) + 1;
}

async function idExists(supabase: ExperienceClient, id: string): Promise<boolean> {
  const { data, error } = await supabase.from("experience").select("id").eq("id", id).maybeSingle();
  if (error) {
    logFailure(error);
    throw new Error(SAVE_FAILED);
  }
  return Boolean(data);
}

async function availableId(supabase: ExperienceClient, base: string): Promise<string | null> {
  if (!(await idExists(supabase, base))) return base;

  for (let suffix = 2; suffix < 20; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!(await idExists(supabase, candidate))) return candidate;
  }

  return null;
}

export async function saveAdminExperience(
  draft: ExperienceDraft,
  existingId: string | null,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };

  const supabase = await experienceClient();
  let id = existingId;

  if (id) {
    const { data, error } = await supabase.from("experience").select("id").eq("id", id).maybeSingle();
    if (error || !data) {
      logFailure(error);
      return { ok: false, error: SAVE_FAILED };
    }
  } else {
    const base = experienceRecordId(draft.organisation, draft.role);
    if (!base) return { ok: false, error: "Use an organization and role made of letters or numbers." };
    id = await availableId(supabase, base);
    if (!id) return { ok: false, error: SAVE_FAILED };
  }

  const write = experienceWrite(id, draft) as unknown as Record<string, unknown>;
  const saved = existingId
    ? await supabase.from("experience").update(write).eq("id", id).select("id").maybeSingle()
    : await supabase.from("experience").insert(write).select("id").maybeSingle();

  if (saved.error || !saved.data) {
    logFailure(saved.error);
    return { ok: false, error: saved.error?.code === "23505" ? "That experience already exists." : SAVE_FAILED };
  }

  updateTag("portfolio");
  return { ok: true, id: text((saved.data as { id?: unknown }).id) || id };
}

export async function deleteAdminExperience(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const access = await getAdminAccess();
    if (access !== "admin") return { ok: false, error: DELETE_FAILED };
  } catch {
    return { ok: false, error: DELETE_FAILED };
  }

  if (!id) return { ok: false, error: DELETE_FAILED };

  const supabase = await experienceClient();
  const existing = await supabase.from("experience").select("id").eq("id", id).maybeSingle();

  if (existing.error || !existing.data) {
    logFailure(existing.error);
    return { ok: false, error: DELETE_FAILED };
  }

  const removed = await supabase.from("experience").delete().eq("id", id);

  if (removed.error) {
    logFailure(removed.error);
    return { ok: false, error: DELETE_FAILED };
  }

  updateTag("portfolio");
  return { ok: true };
}
