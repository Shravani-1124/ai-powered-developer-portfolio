"use client";

import { useState } from "react";
import { removeExperience } from "@/app/admin/experience-actions";

export function DeleteExperience({ id, title }: { id: string; title: string }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex min-h-11 items-center border border-line px-5 font-sans text-base text-muted transition-colors duration-200 hover:text-ink"
      >
        Delete experience
      </button>
    );
  }

  return (
    <form action={removeExperience} className="border border-line p-5">
      <input type="hidden" name="id" value={id} />
      <p className="font-sans text-base leading-relaxed text-ink">Delete {title}? This cannot be undone.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="submit" className="inline-flex min-h-11 items-center border border-accent px-5 font-sans text-base text-accent-soft hover:text-ink">
          Delete this experience
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="inline-flex min-h-11 items-center border border-line px-5 font-sans text-base text-muted hover:text-ink"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
