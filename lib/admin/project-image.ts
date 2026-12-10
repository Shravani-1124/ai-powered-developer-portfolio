import { PORTRAIT_BUCKET } from "@/lib/admin/portrait";
import type { PortraitExtension } from "@/lib/admin/portrait";

const objectPath = /^projects\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export type ProjectThumbnail = {
  id: string;
  alt: string;
  src: string;
  storagePath: string;
};

export function projectImagePath(id: string, extension: PortraitExtension): string {
  const path = `projects/${id.toLowerCase()}.${extension}`;

  if (!objectPath.test(path)) {
    throw new Error("Invalid project image path.");
  }

  return path;
}

export function isManagedProjectPath(path: string): boolean {
  return objectPath.test(path);
}

export function managedProjectPaths(images: unknown): string[] {
  if (!Array.isArray(images)) {
    return [];
  }

  return images.flatMap((image) => {
    if (!image || typeof image !== "object" || Array.isArray(image)) {
      return [];
    }

    const path = (image as { storagePath?: unknown }).storagePath;
    return typeof path === "string" && isManagedProjectPath(path) ? [path] : [];
  });
}

/** Replaces the first image and returns the previous managed object, if it should be deleted. */
export function replaceThumbnail(images: unknown, thumbnail: ProjectThumbnail | null): { images: unknown[]; removedPath: string | null } {
  const current = Array.isArray(images) ? images : [];

  if (!thumbnail) {
    return { images: current, removedPath: null };
  }

  const first = current[0];
  const previous =
    first && typeof first === "object" && !Array.isArray(first) && typeof (first as { storagePath?: unknown }).storagePath === "string"
      ? (first as { storagePath: string }).storagePath
      : null;

  return {
    images: [thumbnail, ...current.slice(1)],
    removedPath: previous && previous !== thumbnail.storagePath && isManagedProjectPath(previous) ? previous : null,
  };
}

export function isProjectImageUrl(url: string, storagePath: string): boolean {
  try {
    const parsed = new URL(url);
    const secure = parsed.protocol === "https:" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    return secure && parsed.pathname === `/storage/v1/object/public/${PORTRAIT_BUCKET}/${storagePath}`;
  } catch {
    return false;
  }
}
