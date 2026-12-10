"use client";

import { useEffect, useState } from "react";
import { portraitFileRejection, validatePortraitAlt } from "@/lib/admin/portrait";
import type { ProfilePortrait as SavedPortrait } from "@/lib/admin/profile";
import { ProfilePortrait } from "@/components/ui/ProfilePortrait";
import { displayedPortrait } from "@/lib/content/profile-portrait";

type UploadResult = {
  ok: true;
  portrait: SavedPortrait;
  message: string;
} | {
  ok: false;
  error: string;
};

export function PortraitUpload({
  portrait,
  name,
  role,
  headline,
  onSaved,
}: {
  portrait: SavedPortrait | null;
  name: string;
  role: string;
  headline: string;
  onSaved: (portrait: SavedPortrait) => void;
}) {
  const [alt, setAlt] = useState(portrait?.alt ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const current = displayedPortrait(portrait, name);
  const shown = preview || current.src;
  const uploading = progress !== null;

  function chooseFile(next: File | null) {
    setFile(next);
    setMessage("");
    setError("");
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return next ? URL.createObjectURL(next) : null;
    });
  }

  function upload() {
    const altResult = validatePortraitAlt(alt);

    if (!file) {
      setError("Choose a photograph to upload.");
      setMessage("");
      return;
    }

    if (!altResult.ok) {
      setError(altResult.error);
      setMessage("");
      return;
    }

    const rejection = portraitFileRejection(file);

    if (rejection) {
      setError(rejection);
      setMessage("");
      return;
    }

    const body = new FormData();
    body.set("file", file);
    body.set("alt", altResult.alt);
    const request = new XMLHttpRequest();
    request.open("POST", "/admin/portrait");
    setProgress(0);
    setError("");
    setMessage("");

    request.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      setProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };

    request.onerror = () => {
      setProgress(null);
      setError("Could not save the photograph.");
    };

    request.onload = () => {
      setProgress(null);
      let result: UploadResult = { ok: false, error: "Could not save the photograph." };

      try {
        const parsed = JSON.parse(request.responseText) as UploadResult;
        if (parsed && typeof parsed === "object" && "ok" in parsed) result = parsed;
      } catch {
        result = { ok: false, error: "Could not save the photograph." };
      }

      if (!result.ok || !result.portrait?.src) {
        setError(result.ok ? "Could not save the photograph." : result.error || "Could not save the photograph.");
        return;
      }

      setFile(null);
      setPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
      setAlt(result.portrait.alt);
      setMessage(result.message);
      onSaved(result.portrait);
    };

    request.send(body);
  }

  return (
    <section aria-label="Profile preview">
      <div className="grid items-end gap-8 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-12">
        <ProfilePortrait src={shown} alt={alt || current.alt} />
        <div className="min-w-0 pb-1">
          <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Preview</p>
          <h2 className="mt-4 font-display text-4xl font-medium tracking-[-0.03em] text-ink md:text-5xl">{name.trim() || "Name"}</h2>
          <p className="mt-4 font-sans text-lg text-accent-soft">{role.trim() || "Professional title"}</p>
          <p className="mt-3 max-w-xl font-sans text-base leading-relaxed text-muted">{headline.trim() || "Headline"}</p>
        </div>
      </div>
      <div className="mt-10 border-t border-line pt-8">
        <div className="grid gap-6 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)_auto] md:items-end">
          <label className="block">
            <span className="font-sans text-sm text-muted">Photograph description</span>
            <input
              value={alt}
              onChange={(event) => setAlt(event.target.value)}
              disabled={uploading}
              className="mt-2 w-full border border-line bg-paper-deep px-3 py-3 font-sans text-base text-ink outline-none transition-colors duration-200 focus:border-accent disabled:opacity-60"
            />
          </label>
          <label className="block">
            <span className="font-sans text-sm text-muted">Photograph</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              aria-describedby="portrait-storage"
              onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
              className="mt-2 block w-full font-sans text-sm text-muted file:mr-3 file:border file:border-line file:bg-transparent file:px-3 file:py-2 file:font-sans file:text-sm file:text-ink disabled:opacity-60"
            />
          </label>
          <button
            type="button"
            onClick={upload}
            disabled={uploading}
            className="inline-flex min-h-11 items-center self-end border-b border-accent pb-px font-sans text-base text-accent-soft transition-colors duration-200 hover:text-ink disabled:opacity-60"
          >
            Replace photograph
          </button>
        </div>
        <p id="portrait-storage" className="mt-4 max-w-xl font-sans text-sm leading-relaxed text-muted">
          JPEG, PNG, or WebP. 5 MB maximum. The file is stored in the portfolio-images bucket after that bucket and its admin
          policies have been created.
        </p>
        {uploading ? (
          <div className="mt-5 max-w-xl" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ?? 0} aria-label="Upload progress">
            <div className="h-px bg-line">
              <div className="h-px bg-accent transition-[width] duration-200" style={{ width: `${progress ?? 0}%` }} />
            </div>
            <p className="mt-2 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
              {(progress ?? 0) < 100 ? `${progress ?? 0}%` : "Saving the photograph"}
            </p>
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="mt-4 max-w-xl font-sans text-sm text-ink">
            {error}
          </p>
        ) : null}
        {message ? <p className="mt-4 max-w-xl font-sans text-sm text-accent-soft">{message}</p> : null}
      </div>
    </section>
  );
}
