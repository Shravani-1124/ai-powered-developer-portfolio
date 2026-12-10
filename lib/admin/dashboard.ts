import { findAdminSection, mapListItem, type AdminListItem, type AdminSectionSlug } from "@/lib/admin/sections";
import { createSessionClient } from "@/lib/supabase/session";

type RowClient = {
  from(table: string): {
    select(columns: string): {
      order(column: string, options: { ascending: boolean }): {
        limit(count: number): PromiseLike<{ data: unknown; error: { message: string } | null }>;
      } & PromiseLike<{ data: unknown; error: { message: string } | null }>;
    };
  };
};

const tables: Record<AdminSectionSlug, string> = {
  projects: "projects",
  experience: "experience",
  education: "education",
  skills: "skill_groups",
  achievements: "achievements",
  leadership: "leadership",
};

function dashboardError(): Error {
  return new Error("Could not read the admin dashboard.");
}

function rowsOf(data: unknown): Record<string, unknown>[] {
  if (!Array.isArray(data)) {
    return [];
  }

  return data.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object");
}

function listFrom(data: unknown, titleKey: string, detailKey?: string): AdminListItem[] {
  return rowsOf(data).flatMap((row) => {
    const item = mapListItem({
      id: row.id,
      title: row[titleKey],
      detail: detailKey ? row[detailKey] : undefined,
      status: row.status,
    });

    return item ? [item] : [];
  });
}

async function listQuery(client: RowClient, table: string, columns: string) {
  const { data, error } = await client.from(table).select(columns).order("display_order", { ascending: true });

  if (error) {
    throw dashboardError();
  }

  return data;
}

async function sessionReader(): Promise<RowClient> {
  const client: unknown = await createSessionClient();
  return client as RowClient;
}

export async function getAdminSectionList(slug: AdminSectionSlug) {
  const section = findAdminSection(slug);

  if (!section) {
    throw dashboardError();
  }

  const supabase = await sessionReader();
  const columns: Record<AdminSectionSlug, { columns: string; title: string; detail?: string }> = {
    projects: { columns: "id, title, category, status, display_order", title: "title", detail: "category" },
    experience: { columns: "id, role, organisation, status, display_order", title: "role", detail: "organisation" },
    education: { columns: "id, credential, institution, status, display_order", title: "credential", detail: "institution" },
    skills: { columns: "id, label, display_order", title: "label" },
    achievements: { columns: "id, description, status, display_order", title: "description" },
    leadership: { columns: "id, role, organisation, status, display_order", title: "role", detail: "organisation" },
  };
  const shape = columns[slug];
  const data = await listQuery(supabase, tables[slug], shape.columns);

  return {
    section,
    items: listFrom(data, shape.title, shape.detail),
  };
}

export async function getAdminAccountEmail(): Promise<string | null> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user?.email) {
    return null;
  }

  return data.user.email;
}
