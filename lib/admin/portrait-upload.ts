import { revalidateTag } from "next/cache";
import {
  PORTRAIT_BUCKET,
  portraitFailureKind,
  portraitObjectPath,
  portraitToReplace,
  storedPortraitPath,
  validatePortraitAlt,
  validatePortraitBytes,
} from "@/lib/admin/portrait";
import { createSessionClient, getAdminAccess } from "@/lib/supabase/session";

export type SavedPortrait = {
  id: string;
  alt: string;
  src: string;
  storagePath: string;
};

export type PortraitUploadResult =
  | { ok: true; portrait: SavedPortrait; message: string }
  | { ok: false; error: string; status: number };

type StorageError = { message: string; statusCode?: string | number } | null;

type PortraitClient = {
  from(table: "profiles"): {
    select(columns: "portrait"): {
      eq(column: "id", value: "site"): {
        maybeSingle(): Promise<{ data: { portrait: unknown } | null; error: StorageError }>;
      };
    };
    update(values: { portrait: SavedPortrait }): {
      eq(column: "id", value: "site"): {
        select(columns: "id"): {
          maybeSingle(): Promise<{ data: { id: string } | null; error: StorageError }>;
        };
      };
    };
  };
  storage: {
    from(bucket: string): {
      upload(
        path: string,
        body: Uint8Array,
        options: { contentType: string; upsert: false },
      ): Promise<{ data: { path: string } | null; error: StorageError }>;
      remove(paths: string[]): Promise<{ data: unknown; error: StorageError }>;
      getPublicUrl(path: string): { data: { publicUrl: string } };
    };
  };
};

const MISSING_BUCKET = "The portfolio-images bucket does not exist yet. Create it with the storage SQL, then try the upload again.";
const SAVE_FAILED = "Could not save the photograph.";

function failure(kind: ReturnType<typeof portraitFailureKind>, status: number): PortraitUploadResult {
  if (kind === "missing-bucket") {
    return { ok: false, error: MISSING_BUCKET, status: 404 };
  }

  return { ok: false, error: SAVE_FAILED, status };
}

function logPortraitFailure(error: StorageError) {
  const message = (error?.message ?? "Storage request failed").replace(/https?:\/\/\S+/g, "[url]").slice(0, 180);
  console.error("[portrait] storage request failed", { status: error?.statusCode ?? "unknown", message });
}

async function portraitClient(): Promise<PortraitClient> {
  const client: unknown = await createSessionClient();
  return client as PortraitClient;
}

function publicPortraitUrl(url: string, storagePath: string): boolean {
  try {
    const parsed = new URL(url);
    const secure = parsed.protocol === "https:" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    return secure && parsed.pathname === `/storage/v1/object/public/${PORTRAIT_BUCKET}/${storagePath}`;
  } catch {
    return false;
  }
}

/**
 * Stores a new portrait with the signed-in admin session, then deletes the previous object.
 * The service-role key is never read. The bucket itself is not created here.
 */
export async function replaceProfilePortrait(bytes: Uint8Array, altText: string): Promise<PortraitUploadResult> {
  const file = validatePortraitBytes(bytes);
  if (!file.ok) return { ok: false, error: file.error, status: 400 };

  const alt = validatePortraitAlt(altText);
  if (!alt.ok) return { ok: false, error: alt.error, status: 400 };

  try {
    const access = await getAdminAccess();

    if (access !== "admin") {
      return { ok: false, error: SAVE_FAILED, status: access === "anonymous" ? 401 : 403 };
    }
  } catch {
    return { ok: false, error: SAVE_FAILED, status: 403 };
  }

  const supabase = await portraitClient();
  const current = await supabase.from("profiles").select("portrait").eq("id", "site").maybeSingle();

  if (current.error || !current.data) {
    logPortraitFailure(current.error);
    return failure(portraitFailureKind(current.error), 403);
  }

  const id = crypto.randomUUID();
  const storagePath = portraitObjectPath(id, file.file.extension);
  const bucket = supabase.storage.from(PORTRAIT_BUCKET);
  const uploaded = await bucket.upload(storagePath, bytes, { contentType: file.file.contentType, upsert: false });

  if (uploaded.error || !uploaded.data) {
    logPortraitFailure(uploaded.error);
    return failure(portraitFailureKind(uploaded.error), 502);
  }

  const src = bucket.getPublicUrl(storagePath).data.publicUrl;

  if (!publicPortraitUrl(src, storagePath)) {
    await bucket.remove([storagePath]);
    return { ok: false, error: SAVE_FAILED, status: 502 };
  }

  const portrait: SavedPortrait = { id, alt: alt.alt, src, storagePath };
  const saved = await supabase.from("profiles").update({ portrait }).eq("id", "site").select("id").maybeSingle();

  if (saved.error || !saved.data) {
    logPortraitFailure(saved.error);
    await bucket.remove([storagePath]);
    return { ok: false, error: SAVE_FAILED, status: 403 };
  }

  try {
    revalidateTag("portfolio", { expire: 0 });
  } catch (error) {
    console.error("[portrait] cache refresh failed", error instanceof Error ? error.name : "Error");
  }

  const previous = portraitToReplace(storedPortraitPath(current.data.portrait), storagePath);

  if (!previous) {
    return { ok: true, portrait, message: "Photograph saved." };
  }

  const removed = await bucket.remove([previous]);

  if (removed.error) {
    logPortraitFailure(removed.error);
    return { ok: true, portrait, message: "Photograph saved. The previous file could not be removed." };
  }

  return { ok: true, portrait, message: "Photograph saved." };
}
