export const adminContentSections = [
  { slug: "projects", href: "/admin/projects", label: "Projects", hasStatus: true },
  { slug: "experience", href: "/admin/experience", label: "Experience", hasStatus: true },
  { slug: "education", href: "/admin/education", label: "Education", hasStatus: true },
  { slug: "skills", href: "/admin/skills", label: "Skills", hasStatus: false },
  { slug: "achievements", href: "/admin/achievements", label: "Achievements", hasStatus: true },
  { slug: "leadership", href: "/admin/leadership", label: "Leadership", hasStatus: true },
] as const;

export type AdminSectionSlug = (typeof adminContentSections)[number]["slug"];

export type AdminNavItem = {
  href: string;
  label: string;
  exact: boolean;
};

export const adminNav = [
  { href: "/admin", label: "Profile", exact: true },
  ...adminContentSections.map((section) => ({ href: section.href, label: section.label, exact: false })),
  { href: "/admin/settings", label: "Settings", exact: true },
] as const satisfies readonly AdminNavItem[];

export type AdminCount = {
  slug: AdminSectionSlug;
  label: string;
  href: string;
  total: number;
  published: number | null;
};

export type PublicationLabel = "draft" | "published";

export type AdminRecentItem = {
  id: string;
  slug: AdminSectionSlug;
  href: string;
  title: string;
  detail: string;
  status: PublicationLabel | null;
  updatedAt: string;
};

export type AdminListItem = {
  id: string;
  title: string;
  detail: string;
  status: PublicationLabel | null;
};

export function findAdminSection(slug: string) {
  return adminContentSections.find((section) => section.slug === slug);
}

export function isAdminDashboardPath(pathname: string): boolean {
  return pathname === "/admin" || (pathname.startsWith("/admin/") && !pathname.startsWith("/admin/login"));
}

export function isAdminNavCurrent(href: string, pathname: string, exact: boolean): boolean {
  if (exact) {
    return pathname === href;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function adminCounts(
  totals: Record<AdminSectionSlug, number>,
  published: Partial<Record<AdminSectionSlug, number>>,
): AdminCount[] {
  return adminContentSections.map((section) => ({
    slug: section.slug,
    label: section.label,
    href: section.href,
    total: totals[section.slug],
    published: section.hasStatus ? (published[section.slug] ?? 0) : null,
  }));
}

export function recentAdminItems(items: readonly AdminRecentItem[], limit = 6): AdminRecentItem[] {
  return [...items].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)).slice(0, limit);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function publicationStatus(value: unknown): PublicationLabel | null {
  return value === "draft" || value === "published" ? value : null;
}

function sectionHref(slug: AdminSectionSlug): string {
  return adminContentSections.find((section) => section.slug === slug)?.href ?? "/admin";
}

export function mapRecentItem(
  slug: AdminSectionSlug,
  row: {
    id?: unknown;
    title?: unknown;
    detail?: unknown;
    status?: unknown;
    updatedAt?: unknown;
  },
): AdminRecentItem | null {
  const id = text(row.id);
  const title = text(row.title);
  const updatedAt = text(row.updatedAt);

  if (!id || !title || !updatedAt) {
    return null;
  }

  return {
    id,
    slug,
    href: sectionHref(slug),
    title,
    detail: text(row.detail) ?? "",
    status: publicationStatus(row.status),
    updatedAt,
  };
}

export function mapListItem(row: { id?: unknown; title?: unknown; detail?: unknown; status?: unknown }): AdminListItem | null {
  const id = text(row.id);
  const title = text(row.title);

  if (!id || !title) {
    return null;
  }

  return {
    id,
    title,
    detail: text(row.detail) ?? "",
    status: publicationStatus(row.status),
  };
}
