/**
 * Copies lib/content/data into the Supabase tables.
 *
 * Public pages read the published rows through the cached portfolio repository.
 * After a successful write, this script expires that cache on the local site.
 * It does not seed admin_users.
 *
 * Setup:
 *   cp .env.example .env.local
 *   # paste SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY into .env.local
 *
 * Preview the rows without connecting:
 *   npm run seed -- --dry-run
 *
 * Write to the database:
 *   npm run seed
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { achievements } from "../lib/content/data/achievements";
import { contact } from "../lib/content/data/contact";
import { education } from "../lib/content/data/education";
import { experience } from "../lib/content/data/experience";
import { leadership } from "../lib/content/data/leadership";
import { profile } from "../lib/content/data/profile";
import { projects } from "../lib/content/data/projects";
import { skills } from "../lib/content/data/skills";
import { refreshPublishedPortfolioCache } from "../lib/content/revalidate-portfolio";
import type { ContentImage } from "../lib/content/types";

const SINGLETON_ID = "site";

type SeedTable = {
  table: string;
  rows: readonly Record<string, unknown>[];
};

function loadEnvFile(filename: string) {
  const path = resolve(process.cwd(), filename);

  if (!existsSync(path)) {
    return;
  }

  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) {
      continue;
    }

    const separator = trimmed.indexOf("=");
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();

    if (
      (value.startsWith("\"") && value.endsWith("\"")) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function optionalText(value: string | null | undefined): string | null {
  return value ?? null;
}

function imageJson(image: ContentImage) {
  return {
    id: image.id,
    alt: image.alt,
    src: image.src ?? null,
    storagePath: image.storagePath ?? null,
  };
}

function assertUniqueIds(table: string, rows: readonly { id: string }[]) {
  const seen = new Set<string>();

  for (const row of rows) {
    if (seen.has(row.id)) {
      throw new Error(`${table} has a duplicate id: ${row.id}`);
    }

    seen.add(row.id);
  }
}

function seedRows(): SeedTable[] {
  const tables: SeedTable[] = [
    {
      table: "profiles",
      rows: [
        {
          id: SINGLETON_ID,
          name: profile.name,
          role: profile.role,
          institution: profile.institution,
          headline: profile.headline,
          introduction: profile.introduction,
          biography: profile.biography,
          interests: profile.interests,
          portrait: profile.portrait ? imageJson(profile.portrait) : null,
        },
      ],
    },
    {
      table: "contact",
      rows: [
        {
          id: SINGLETON_ID,
          title: contact.title,
          line: contact.line,
          note: contact.note,
          email: contact.email,
          linkedin_url: optionalText(contact.linkedinUrl),
          github_url: optionalText(contact.githubUrl),
          resume_url: optionalText(contact.resumeUrl),
        },
      ],
    },
    {
      table: "projects",
      rows: projects.map((project) => ({
        id: project.id,
        slug: project.slug,
        title: project.title,
        subtitle: project.subtitle,
        short_description: project.shortDescription,
        overview: project.overview,
        problem: optionalText(project.problem),
        solution: optionalText(project.solution),
        stack: project.stack,
        features_label: project.featuresLabel,
        features: project.features,
        challenges: project.challenges ?? [],
        learnings_label: project.learningsLabel,
        learnings: project.learnings,
        github_url: optionalText(project.githubUrl),
        live_url: optionalText(project.liveUrl),
        docs_url: optionalText(project.docsUrl),
        images: project.images.map(imageJson),
        start_date: optionalText(project.startDate),
        end_date: optionalText(project.endDate),
        card_meta: optionalText(project.cardMeta),
        progress_note: optionalText(project.progressNote),
        category: project.category,
        indicators: project.indicators ?? [],
        status: project.status,
        featured: project.featured,
        display_order: project.displayOrder,
      })),
    },
    {
      table: "experience",
      rows: experience.map((entry) => ({
        id: entry.id,
        organisation: entry.organisation,
        role: entry.role,
        employment_type: optionalText(entry.employmentType),
        start_date: entry.startDate,
        end_date: optionalText(entry.endDate),
        description: optionalText(entry.description),
        responsibilities: entry.responsibilities,
        achievements: entry.achievements,
        technologies: entry.technologies,
        status: entry.status,
        display_order: entry.displayOrder,
      })),
    },
    {
      table: "education",
      rows: education.map((entry, index) => ({
        id: entry.id,
        institution: entry.institution,
        credential: entry.credential,
        start_date: entry.startDate,
        end_date: optionalText(entry.endDate),
        coursework: entry.coursework,
        status: entry.status,
        display_order: index + 1,
      })),
    },
    {
      table: "skill_groups",
      rows: skills.map((group, index) => ({
        id: group.id,
        label: group.label,
        items: group.items,
        display_order: index + 1,
      })),
    },
    {
      table: "achievements",
      rows: achievements.map((item, index) => ({
        id: item.id,
        description: item.description,
        status: item.status,
        display_order: index + 1,
      })),
    },
    {
      table: "leadership",
      rows: leadership.map((entry) => ({
        id: entry.id,
        organisation: entry.organisation,
        role: entry.role,
        start_date: entry.startDate,
        end_date: optionalText(entry.endDate),
        summary: optionalText(entry.summary),
        contributions: entry.contributions,
        status: entry.status,
        display_order: entry.displayOrder,
      })),
    },
  ];

  for (const entry of tables) {
    assertUniqueIds(
      entry.table,
      entry.rows.filter((row): row is { id: string } => typeof row.id === "string"),
    );
  }

  return tables;
}

const SECRET_KEY_PREFIX = "sb_secret_";
const PUBLISHABLE_KEY_PREFIX = "sb_publishable_";

function jwtRole(key: string): string | undefined {
  const payload = key.split(".")[1];

  if (!payload) {
    return undefined;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { role?: unknown };
    return typeof decoded.role === "string" ? decoded.role : undefined;
  } catch {
    return undefined;
  }
}

/** Current sb_secret_ keys are not JWTs. Legacy service_role keys are JWTs. */
export function isServerSecretKey(key: string): boolean {
  if (key.startsWith(PUBLISHABLE_KEY_PREFIX)) {
    return false;
  }

  if (key.startsWith(SECRET_KEY_PREFIX)) {
    const body = key.slice(SECRET_KEY_PREFIX.length);
    return /^[A-Za-z0-9_-]{20,}$/.test(body);
  }

  return jwtRole(key) === "service_role";
}

function requireServiceRole(): { url: string; key: string } {
  loadEnvFile(".env.local");
  loadEnvFile(".env");

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local. See .env.example.");
  }

  if (!isServerSecretKey(key)) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY must be an sb_secret_ key or a legacy service_role JWT, not a publishable or anon key.",
    );
  }

  return { url, key };
}

async function upsertAll(client: SupabaseClient, tables: readonly SeedTable[]) {
  for (const entry of tables) {
    const { error } = await client.from(entry.table).upsert(entry.rows, { onConflict: "id" });

    if (error) {
      throw new Error(`${entry.table}: ${error.message}`);
    }

    console.log(`${entry.table}: upserted ${entry.rows.length}`);
  }
}

function printPlan(tables: readonly SeedTable[]) {
  for (const entry of tables) {
    const ids = entry.rows.map((row) => String(row.id)).join(", ");
    console.log(`${entry.table}: ${ids}`);
  }
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const tables = seedRows();

  if (dryRun) {
    console.log("Dry run. No database connection and no writes.");
    printPlan(tables);
    return;
  }

  const { url, key } = requireServiceRole();
  const client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  await upsertAll(client, tables);

  const refreshed = await refreshPublishedPortfolioCache(key);
  console.log(
    refreshed
      ? "Refreshed the published portfolio cache."
      : "Published rows were saved. The running site cache was not refreshed.",
  );
}

const entry = process.argv[1] ?? "";

if (entry.endsWith("seed-portfolio.ts")) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Seed failed.";
    console.error(message);
    process.exitCode = 1;
  });
}
