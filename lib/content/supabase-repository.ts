import type { SupabaseClient } from "@supabase/supabase-js";
import { byDisplayOrder, mapAchievement, mapContact, mapEducation, mapExperience, mapLeadership, mapProfile, mapProject, mapSkillGroup, published } from "@/lib/content/map";
import type { PortfolioRepository } from "@/lib/content/repository";

export type ContentReader = {
  projects(): Promise<unknown[]>;
  featuredProjects(): Promise<unknown[]>;
  projectBySlug(slug: string): Promise<unknown | null>;
  experience(): Promise<unknown[]>;
  education(): Promise<unknown[]>;
  skills(): Promise<unknown[]>;
  achievements(): Promise<unknown[]>;
  leadership(): Promise<unknown[]>;
  profile(): Promise<unknown | null>;
  contact(): Promise<unknown | null>;
};

const projectColumns =
  "id, slug, title, subtitle, short_description, overview, problem, solution, stack, features_label, features, challenges, learnings_label, learnings, github_url, live_url, docs_url, images, start_date, end_date, card_meta, progress_note, category, indicators, status, featured, display_order";

function readError(table: string): Error {
  return new Error(`Could not read ${table}.`);
}

type QueryResult = { data: unknown; error: { message: string } | null };

type FilterableQuery = {
  eq(column: string, value: string | boolean): FilterableQuery;
  order(column: string, options: { ascending: boolean }): PromiseLike<QueryResult>;
  maybeSingle(): PromiseLike<QueryResult>;
};

type PublicReaderClient = {
  from(table: string): {
    select(columns: string): FilterableQuery;
  };
};

async function rows(query: PromiseLike<QueryResult>, table: string): Promise<unknown[]> {
  const { data, error } = await query;

  if (error || !Array.isArray(data)) {
    throw readError(table);
  }

  return data;
}

async function one(query: PromiseLike<QueryResult>, table: string): Promise<unknown | null> {
  const { data, error } = await query;

  if (error) {
    throw readError(table);
  }

  return data;
}

export function createSupabaseReader(client: PublicReaderClient): ContentReader {
  const publishedList = (table: string, columns: string) =>
    rows(client.from(table).select(columns).eq("status", "published").order("display_order", { ascending: true }), table);

  return {
    projects: () => publishedList("projects", projectColumns),
    featuredProjects: () =>
      rows(
        client
          .from("projects")
          .select(projectColumns)
          .eq("status", "published")
          .eq("featured", true)
          .order("display_order", { ascending: true }),
        "projects",
      ),
    async projectBySlug(slug: string) {
      return one(
        client.from("projects").select(projectColumns).eq("slug", slug).eq("status", "published").maybeSingle(),
        "projects",
      );
    },
    experience: () =>
      publishedList(
        "experience",
        "id, organisation, role, employment_type, start_date, end_date, description, responsibilities, achievements, technologies, status, display_order",
      ),
    education: () =>
      publishedList("education", "id, institution, credential, start_date, end_date, coursework, status, display_order"),
    skills: () =>
      rows(client.from("skill_groups").select("id, label, items, display_order").order("display_order", { ascending: true }), "skill_groups"),
    achievements: () => publishedList("achievements", "id, description, status, display_order"),
    leadership: () =>
      publishedList(
        "leadership",
        "id, organisation, role, start_date, end_date, summary, contributions, status, display_order",
      ),
    profile: () =>
      one(
        client
          .from("profiles")
          .select("name, role, institution, headline, introduction, biography, interests, portrait")
          .eq("id", "site")
          .maybeSingle(),
        "profiles",
      ),
    contact: () =>
      one(
        client
          .from("contact")
          .select("title, line, note, email, linkedin_url, github_url, resume_url")
          .eq("id", "site")
          .maybeSingle(),
        "contact",
      ),
  };
}

export function createSupabaseRepository(reader: ContentReader): PortfolioRepository {
  return {
    async getProfile() {
      const row = await reader.profile();

      if (!row) {
        throw new Error("Could not read profiles.");
      }

      return mapProfile(row);
    },
    async getContact() {
      const row = await reader.contact();

      if (!row) {
        throw new Error("Could not read contact.");
      }

      return mapContact(row);
    },
    async getProjects() {
      const rows = await reader.projects();
      return published(byDisplayOrder(rows.map(mapProject)));
    },
    async getFeaturedProjects() {
      const rows = await reader.featuredProjects();
      return published(byDisplayOrder(rows.map(mapProject))).filter((project) => project.featured);
    },
    async getProject(slug: string) {
      const row = await reader.projectBySlug(slug);

      if (!row) {
        return undefined;
      }

      const project = mapProject(row);
      return project.status === "published" ? project : undefined;
    },
    async getExperience() {
      const rows = await reader.experience();
      return published(byDisplayOrder(rows.map(mapExperience)));
    },
    async getEducation() {
      const rows = await reader.education();

      return published(byDisplayOrder(rows.map(mapEducation))).map((entry) => ({
        id: entry.id,
        institution: entry.institution,
        credential: entry.credential,
        startDate: entry.startDate,
        endDate: entry.endDate,
        coursework: entry.coursework,
        status: entry.status,
      }));
    },
    async getSkills() {
      const rows = await reader.skills();

      return byDisplayOrder(rows.map(mapSkillGroup)).map((group) => ({
        id: group.id,
        label: group.label,
        items: group.items,
      }));
    },
    async getAchievements() {
      const rows = await reader.achievements();

      return published(byDisplayOrder(rows.map(mapAchievement))).map((item) => ({
        id: item.id,
        description: item.description,
        status: item.status,
      }));
    },
    async getLeadership() {
      const rows = await reader.leadership();
      return published(byDisplayOrder(rows.map(mapLeadership)));
    },
  };
}

export function createSupabaseRepositoryFromClient(client: SupabaseClient): PortfolioRepository {
  return createSupabaseRepository(createSupabaseReader(client as unknown as PublicReaderClient));
}
