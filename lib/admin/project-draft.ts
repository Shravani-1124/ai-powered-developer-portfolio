export type ProjectStatus = "draft" | "published";

export type ProjectDraftInput = {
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
  status: string;
};

export type ProjectDraft = {
  title: string;
  slug: string;
  subtitle: string;
  category: string;
  shortDescription: string;
  overview: string[];
  stack: string[];
  githubUrl: string | null;
  liveUrl: string | null;
  docsUrl: string | null;
  displayOrder: number;
  status: ProjectStatus;
};

export type StoredProjectFields = {
  id: string;
  problem: string | null;
  solution: string | null;
  features_label: string;
  features: string[];
  challenges: string[];
  learnings_label: string;
  learnings: string[];
  start_date: string | null;
  end_date: string | null;
  card_meta: string | null;
  progress_note: string | null;
  indicators: string[];
  featured: boolean;
};

export type ProjectWrite = StoredProjectFields & {
  slug: string;
  title: string;
  subtitle: string;
  short_description: string;
  overview: string[];
  stack: string[];
  github_url: string | null;
  live_url: string | null;
  docs_url: string | null;
  images: unknown[];
  category: string;
  status: ProjectStatus;
  display_order: number;
};

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugFromTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function parseProjectDraft(input: ProjectDraftInput): { ok: true; value: ProjectDraft } | { ok: false; error: string } {
  const title = required(input.title, "Add a title.");
  if (!title.ok) return title;
  const slug = required(input.slug, "Add a slug.");
  if (!slug.ok) return slug;
  if (slug.value === "new" || !slugPattern.test(slug.value)) {
    return { ok: false, error: "Use a slug of lowercase letters, numbers, and single hyphens." };
  }
  const subtitle = required(input.subtitle, "Add a subtitle.");
  if (!subtitle.ok) return subtitle;
  const category = required(input.category, "Add a category.");
  if (!category.ok) return category;
  const shortDescription = required(input.shortDescription, "Add a short description.");
  if (!shortDescription.ok) return shortDescription;
  const overview = paragraphs(input.overview, "Add a full description.");
  if (!overview.ok) return overview;
  const githubUrl = optionalUrl(input.githubUrl, "GitHub");
  if (!githubUrl.ok) return githubUrl;
  const liveUrl = optionalUrl(input.liveUrl, "Live demo");
  if (!liveUrl.ok) return liveUrl;
  const docsUrl = optionalUrl(input.docsUrl, "API documentation");
  if (!docsUrl.ok) return docsUrl;
  const displayOrder = wholeNumber(input.displayOrder);
  if (!displayOrder.ok) return displayOrder;
  if (input.status !== "draft" && input.status !== "published") {
    return { ok: false, error: "Choose draft or published." };
  }

  return {
    ok: true,
    value: {
      title: title.value,
      slug: slug.value,
      subtitle: subtitle.value,
      category: category.value,
      shortDescription: shortDescription.value,
      overview: overview.value,
      stack: lines(input.stack),
      githubUrl: githubUrl.value,
      liveUrl: liveUrl.value,
      docsUrl: docsUrl.value,
      displayOrder: displayOrder.value,
      status: input.status,
    },
  };
}

/** Keeps case-study fields that this form does not edit. */
export function mergeProjectWrite(existing: StoredProjectFields | null, draft: ProjectDraft, images: unknown[]): ProjectWrite {
  return {
    id: existing?.id ?? draft.slug,
    slug: draft.slug,
    title: draft.title,
    subtitle: draft.subtitle,
    short_description: draft.shortDescription,
    overview: draft.overview,
    problem: existing?.problem ?? null,
    solution: existing?.solution ?? null,
    stack: draft.stack,
    features_label: existing?.features_label ?? "Key features",
    features: existing?.features ?? [],
    challenges: existing?.challenges ?? [],
    learnings_label: existing?.learnings_label ?? "What I learned",
    learnings: existing?.learnings ?? [],
    github_url: draft.githubUrl,
    live_url: draft.liveUrl,
    docs_url: draft.docsUrl,
    images,
    start_date: existing?.start_date ?? null,
    end_date: existing?.end_date ?? null,
    card_meta: existing?.card_meta ?? null,
    progress_note: existing?.progress_note ?? null,
    category: draft.category,
    indicators: existing?.indicators ?? [],
    status: draft.status,
    featured: existing?.featured ?? false,
    display_order: draft.displayOrder,
  };
}

function required(value: string, error: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = value.trim();
  return trimmed ? { ok: true, value: trimmed } : { ok: false, error };
}

function paragraphs(value: string, error: string): { ok: true; value: string[] } | { ok: false; error: string } {
  const items = value
    .split(/\n\s*\n/)
    .map((item) => item.trim())
    .filter(Boolean);

  return items.length > 0 ? { ok: true, value: items } : { ok: false, error };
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

function optionalUrl(value: string, label: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = value.trim();

  if (!trimmed) {
    return { ok: true, value: null };
  }

  try {
    const url = new URL(trimmed);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return { ok: false, error: `${label} needs a full http or https link.` };
    }

    return { ok: true, value: url.toString() };
  } catch {
    return { ok: false, error: `${label} needs a full http or https link.` };
  }
}
