import { updateTag } from "next/cache";
import { portraitFailureKind, PORTRAIT_BUCKET, type PortraitFile } from "@/lib/admin/portrait";
import { isProjectImageUrl, managedProjectPaths, projectImagePath, replaceThumbnail, type ProjectThumbnail } from "@/lib/admin/project-image";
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
  thumbnailSrc: string | null;
  thumbnailAlt: string;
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
  thumbnailSrc: string | null;
  thumbnailAlt: string;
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
  storage: {
    from(bucket: string): {
      upload(path: string, body: Uint8Array, options: { contentType: string; upsert: false }): Promise<{ data: { path: string } | null; error: StorageError }>;
      remove(paths: string[]): Promise<{ error: StorageError }>;
      getPublicUrl(path: string): { data: { publicUrl: string } };
    };
  };
};

const SAVE_FAILED = "Could not save the project.";
const DELETE_FAILED = "Could not delete the project.";
const MISSING_BUCKET = "The portfolio-images bucket does not exist yet. Create it with the storage SQL, then try again.";
const POLICY_DENIED = "Project images are not allowed in storage yet. Run the project image storage SQL, then try again.";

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

function thumbnailOf(images: unknown): { src: string | null; alt: string } {
  if (!Array.isArray(images)) {
    return { src: null, alt: "" };
  }

  const first = images.find((image) => image && typeof image === "object" && typeof (image as { src?: unknown }).src === "string");

  if (!first || typeof first !== "object") {
    return { src: null, alt: "" };
  }

  return {
    src: text((first as { src?: unknown }).src) || null,
    alt: text((first as { alt?: unknown }).alt),
  };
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
  "id, slug, title, subtitle, short_description, overview, problem, solution, stack, features_label, features, challenges, learnings_label, learnings, github_url, live_url, docs_url, images, start_date, end_date, card_meta, progress_note, category, indicators, status, featured, display_order";

export async function listAdminProjects(): Promise<AdminProjectSummary[]> {
  const supabase = await projectClient();
  const { data, error } = await supabase.from("projects").select("id, slug, title, stack, status, display_order, images").order("display_order", { ascending: true });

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

    const thumbnail = thumbnailOf(record.images);

    return [
      {
        id,
        slug: text(record.slug),
        title: text(record.title),
        stack: textList(record.stack),
        status,
        displayOrder: typeof record.display_order === "number" ? record.display_order : 0,
        thumbnailSrc: thumbnail.src,
        thumbnailAlt: thumbnail.alt || text(record.title),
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

  const thumbnail = thumbnailOf(row.images);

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
    thumbnailSrc: thumbnail.src,
    thumbnailAlt: thumbnail.alt,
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

async function uploadThumbnail(
  supabase: ProjectClient,
  file: PortraitFile,
  bytes: Uint8Array,
  alt: string,
): Promise<{ ok: true; thumbnail: ProjectThumbnail } | { ok: false; error: string }> {
  const id = crypto.randomUUID();
  const storagePath = projectImagePath(id, file.extension);
  const bucket = supabase.storage.from(PORTRAIT_BUCKET);
  const uploaded = await bucket.upload(storagePath, bytes, { contentType: file.contentType, upsert: false });

  if (uploaded.error || !uploaded.data) {
    logFailure(uploaded.error);
    const kind = portraitFailureKind(uploaded.error);
    if (kind === "missing-bucket") return { ok: false, error: MISSING_BUCKET };
    if (kind === "denied") return { ok: false, error: POLICY_DENIED };
    return { ok: false, error: SAVE_FAILED };
  }

  const src = bucket.getPublicUrl(storagePath).data.publicUrl;

  if (!isProjectImageUrl(src, storagePath)) {
    await bucket.remove([storagePath]);
    return { ok: false, error: SAVE_FAILED };
  }

  return { ok: true, thumbnail: { id, alt, src, storagePath } };
}

export async function saveAdminProject(
  draft: ProjectDraft,
  existingId: string | null,
  thumbnailBytes: { file: PortraitFile; bytes: Uint8Array } | null,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };

  const supabase = await projectClient();
  const owner = await slugOwner(supabase, draft.slug);

  if (owner && owner !== existingId) {
    return { ok: false, error: "That slug is already used." };
  }

  let existing: StoredProjectFields | null = null;
  let currentImages: unknown = [];

  if (existingId) {
    const { data, error } = await supabase.from("projects").select(editorColumns).eq("id", existingId).maybeSingle();

    if (error || !data || typeof data !== "object") {
      logFailure(error);
      return { ok: false, error: SAVE_FAILED };
    }

    existing = storedFields(data as Record<string, unknown>);
    currentImages = (data as { images?: unknown }).images;
  }

  let uploaded: ProjectThumbnail | null = null;

  if (thumbnailBytes) {
    const stored = await uploadThumbnail(supabase, thumbnailBytes.file, thumbnailBytes.bytes, draft.title);

    if (!stored.ok) {
      return stored;
    }

    uploaded = stored.thumbnail;
  }

  const images = replaceThumbnail(currentImages, uploaded);
  const write = mergeProjectWrite(existing, draft, images.images) as unknown as Record<string, unknown>;
  const saved = existing
    ? await supabase.from("projects").update(write).eq("id", existing.id).select("id").maybeSingle()
    : await supabase.from("projects").insert(write).select("id").maybeSingle();

  if (saved.error || !saved.data) {
    logFailure(saved.error);
    if (uploaded) {
      await supabase.storage.from(PORTRAIT_BUCKET).remove([uploaded.storagePath]);
    }
    const duplicate = saved.error?.code === "23505";
    return { ok: false, error: duplicate ? "That slug is already used." : SAVE_FAILED };
  }

  if (images.removedPath) {
    const removed = await supabase.storage.from(PORTRAIT_BUCKET).remove([images.removedPath]);
    if (removed.error) logFailure(removed.error);
  }

  updateTag("portfolio");
  return { ok: true, id: text((saved.data as { id?: unknown }).id) || text(write.id) };
}

export async function deleteAdminProject(id: string): Promise<{ ok: true; imageWarning: boolean } | { ok: false; error: string }> {
  try {
    const access = await getAdminAccess();
    if (access !== "admin") return { ok: false, error: DELETE_FAILED };
  } catch {
    return { ok: false, error: DELETE_FAILED };
  }

  const supabase = await projectClient();
  const { data, error } = await supabase.from("projects").select("id, images").eq("id", id).maybeSingle();

  if (error || !data) {
    logFailure(error);
    return { ok: false, error: DELETE_FAILED };
  }

  const paths = managedProjectPaths((data as { images?: unknown }).images);
  const removed = await supabase.from("projects").delete().eq("id", id);

  if (removed.error) {
    logFailure(removed.error);
    return { ok: false, error: DELETE_FAILED };
  }

  let imageWarning = false;

  if (paths.length > 0) {
    const files = await supabase.storage.from(PORTRAIT_BUCKET).remove(paths);
    if (files.error) {
      logFailure(files.error);
      imageWarning = true;
    }
  }

  updateTag("portfolio");
  return { ok: true, imageWarning };
}
