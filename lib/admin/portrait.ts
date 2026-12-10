export const PORTRAIT_BUCKET = "portfolio-images";
export const PORTRAIT_MAX_BYTES = 5 * 1024 * 1024;

export type PortraitExtension = "jpg" | "png" | "webp";

export type PortraitFile = {
  contentType: "image/jpeg" | "image/png" | "image/webp";
  extension: PortraitExtension;
};

const clientTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

const objectPath = /^portraits\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export function portraitFileRejection(file: { type: string; size: number }): string | null {
  if (file.size <= 0 || file.size > PORTRAIT_MAX_BYTES) {
    return "Use a JPEG, PNG, or WebP image up to 5 MB.";
  }

  if (file.type && !clientTypes.has(file.type)) {
    return "Use a JPEG, PNG, or WebP image up to 5 MB.";
  }

  return null;
}

export function validatePortraitBytes(bytes: Uint8Array): { ok: true; file: PortraitFile } | { ok: false; error: string } {
  if (bytes.byteLength <= 0 || bytes.byteLength > PORTRAIT_MAX_BYTES) {
    return { ok: false, error: "Use a JPEG, PNG, or WebP image up to 5 MB." };
  }

  const file = detectPortrait(bytes);
  return file ? { ok: true, file } : { ok: false, error: "Use a JPEG, PNG, or WebP image up to 5 MB." };
}

export function validatePortraitAlt(value: string): { ok: true; alt: string } | { ok: false; error: string } {
  const alt = value.trim().replace(/\s+/g, " ");

  if (!alt) {
    return { ok: false, error: "Add a short description of the photograph." };
  }

  if (alt.length > 180) {
    return { ok: false, error: "Use a shorter description of the photograph." };
  }

  return { ok: true, alt };
}

export function portraitObjectPath(id: string, extension: PortraitExtension): string {
  const path = `portraits/${id.toLowerCase()}.${extension}`;

  if (!objectPath.test(path)) {
    throw new Error("Invalid portrait path.");
  }

  return path;
}

export function isManagedPortraitPath(path: string): boolean {
  return objectPath.test(path);
}

/** The previous object is removed only after the new portrait is saved, and only when it is one of our generated paths. */
export function portraitToReplace(currentPath: string | null, nextPath: string): string | null {
  if (!currentPath || currentPath === nextPath || !isManagedPortraitPath(currentPath)) {
    return null;
  }

  return currentPath;
}

export function portraitFailureKind(error: { message?: string; statusCode?: string | number } | null): "missing-bucket" | "denied" | "unknown" {
  if (!error) {
    return "unknown";
  }

  const status = String(error.statusCode ?? "");
  const message = (error.message ?? "").toLowerCase();

  if (status === "404" || message.includes("bucket not found")) {
    return "missing-bucket";
  }

  if (status === "401" || status === "403" || message.includes("row-level security") || message.includes("unauthorized")) {
    return "denied";
  }

  return "unknown";
}

export function storedPortraitPath(portrait: unknown): string | null {
  if (!portrait || typeof portrait !== "object" || Array.isArray(portrait)) {
    return null;
  }

  const path = (portrait as { storagePath?: unknown }).storagePath;
  return typeof path === "string" && isManagedPortraitPath(path) ? path : null;
}

function detectPortrait(bytes: Uint8Array): PortraitFile | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { contentType: "image/png", extension: "png" };
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { contentType: "image/webp", extension: "webp" };
  }

  return null;
}
