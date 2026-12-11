import { updateTag } from "next/cache";
import {
  mergeProjectWrite,
  type ProjectDraft,
  type ProjectStatus,
  type StoredProjectFields,
} from "@/lib/admin/project-draft";
import { createSessionClient, getAdminAccess } from "@/lib/supabase/session";

export type AdminProjectSummary = {
  id: string;
  slug: string;
  title: string;
  stack: string[];
  status: ProjectStatus;
  displayOrder: number;
};

export type AdminProjectRecord = {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  category: string;
  shortDescription: string;
  overview: string;
  stack: string;
  githubUrl: string;
  liveUrl: string;
  docsUrl: string;
  displayOrder: string;
  status: ProjectStatus;
};

type StorageError = { message: string; statusCode?: string | number; code?: string } | null;

type QueryResult = { data: unknown; error: StorageError };

type ProjectClient = {
  from(table: "projects"): {
    select(columns: string): {
      order(column: string, options: { ascending: boolean }): Promise<QueryResult>;
      eq(column: string, value: string): {
        maybeSingle(): Promise<QueryResult>;
      };
      maybeSingle(): Promise<QueryResult>;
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

const SAVE_FAILED = "Could not save the project.";
const DELETE_FAILED = "Could not delete the project.";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function nullable(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function logFailure(error: StorageError) {
  const message = (error?.message ?? "Request failed").replace(/https?:\/\/\S+/g, "[url]").slice(0, 180);
  console.error("[projects] request failed", { status: error?.statusCode ?? error?.code ?? "unknown", message });
}

async function projectClient(): Promise<ProjectClient> {
  const client: unknown = await createSessionClient();
  return client as ProjectClient;
}

async function requireAdmin(): Promise<string | null> {
  try {
    const access = await getAdminAccess();
    return access === "admin" ? null : SAVE_FAILED;
  } catch {
    return SAVE_FAILED;
  }
}

function storedFields(row: Record<string, unknown>): StoredProjectFields {
  return {
    id: text(row.id),
    problem: nullable(row.problem),
    solution: nullable(row.solution),
    features_label: text(row.features_label) || "Key features",
    features: textList(row.features),
    challenges: textList(row.challenges),
    learnings_label: text(row.learnings_label) || "What I learned",
    learnings: textList(row.learnings),
    start_date: nullable(row.start_date),
    end_date: nullable(row.end_date),
    card_meta: nullable(row.card_meta),
    progress_note: nullable(row.progress_note),
    indicators: textList(row.indicators),
    featured: row.featured === true,
  };
}

const editorColumns =
  "id, slug, title, subtitle, short_description, overview, problem, solution, stack, features_label, features, challenges, learnings_label, learnings, github_url, live_url, docs_url, start_date, end_date, card_meta, progress_note, category, indicators, status, featured, display_order";

export async function listAdminProjects(): Promise<AdminProjectSummary[]> {
  const supabase = await projectClient();
  const { data, error } = await supabase.from("projects").select("id, slug, title, stack, status, display_order").order("display_order", { ascending: true });

  if (error || !Array.isArray(data)) {
    throw new Error("Could not read projects.");
  }

  return data.flatMap((row) => {
    if (!row || typeof row !== "object") {
      return [];
    }

    const record = row as Record<string, unknown>;
    const status = record.status === "published" ? "published" : record.status === "draft" ? "draft" : null;
    const id = text(record.id);

    if (!id || !status) {
      return [];
    }

    return [
      {
        id,
        slug: text(record.slug),
        title: text(record.title),
        stack: textList(record.stack),
        status,
        displayOrder: typeof record.display_order === "number" ? record.display_order : 0,
      },
    ];
  });
}

export async function getAdminProject(id: string): Promise<AdminProjectRecord | null> {
  const supabase = await projectClient();
  const { data, error } = await supabase.from("projects").select(editorColumns).eq("id", id).maybeSingle();

  if (error) {
    throw new Error("Could not read the project.");
  }

  if (!data || typeof data !== "object") {
    return null;
  }

  const row = data as Record<string, unknown>;
  const status = row.status === "published" || row.status === "draft" ? row.status : null;

  if (!status) {
    return null;
  }

  return {
    id: text(row.id),
    title: text(row.title),
    slug: text(row.slug),
    subtitle: text(row.subtitle),
    category: text(row.category),
    shortDescription: text(row.short_description),
    overview: textList(row.overview).join("\n\n"),
    stack: textList(row.stack).join("\n"),
    githubUrl: text(row.github_url),
    liveUrl: text(row.live_url),
    docsUrl: text(row.docs_url),
    displayOrder: String(typeof row.display_order === "number" ? row.display_order : 0),
    status,
  };
}

export async function nextProjectOrder(): Promise<number> {
  const projects = await listAdminProjects();
  return projects.reduce((highest, project) => Math.max(highest, project.displayOrder), 0) + 1;
}

async function slugOwner(supabase: ProjectClient, slug: string): Promise<string | null> {
  const { data, error } = await supabase.from("projects").select("id").eq("slug", slug).maybeSingle();

  if (error) {
    logFailure(error);
    throw new Error(SAVE_FAILED);
  }

  if (!data || typeof data !== "object") {
    return null;
  }

  return text((data as { id?: unknown }).id) || null;
}

export async function saveAdminProject(
  draft: ProjectDraft,
  existingId: string | null,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };

  const supabase = await projectClient();
  const owner = await slugOwner(supabase, draft.slug);

  if (owner && owner !== existingId) {
    return { ok: false, error: "That slug is already used." };
  }

  let existing: StoredProjectFields | null = null;

  if (existingId) {
    const { data, error } = await supabase.from("projects").select(editorColumns).eq("id", existingId).maybeSingle();

    if (error || !data || typeof data !== "object") {
      logFailure(error);
      return { ok: false, error: SAVE_FAILED };
    }

    existing = storedFields(data as Record<string, unknown>);
  }

  const write = mergeProjectWrite(existing, draft) as unknown as Record<string, unknown>;
  const saved = existing
    ? await supabase.from("projects").update(write).eq("id", existing.id).select("id").maybeSingle()
    : await supabase.from("projects").insert(write).select("id").maybeSingle();

  if (saved.error || !saved.data) {
    logFailure(saved.error);
    const duplicate = saved.error?.code === "23505";
    return { ok: false, error: duplicate ? "That slug is already used." : SAVE_FAILED };
  }

  updateTag("portfolio");
  return { ok: true, id: text((saved.data as { id?: unknown }).id) || text(write.id) };
}

export async function deleteAdminProject(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const access = await getAdminAccess();
    if (access !== "admin") return { ok: false, error: DELETE_FAILED };
  } catch {
    return { ok: false, error: DELETE_FAILED };
  }

  const supabase = await projectClient();
  const { data, error } = await supabase.from("projects").select("id").eq("id", id).maybeSingle();

  if (error || !data) {
    logFailure(error);
    return { ok: false, error: DELETE_FAILED };
  }

  const removed = await supabase.from("projects").delete().eq("id", id);

  if (removed.error) {
    logFailure(removed.error);
    return { ok: false, error: DELETE_FAILED };
  }

  updateTag("portfolio");
  return { ok: true };
}
