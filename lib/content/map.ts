import type {
  Achievement,
  ContactDetails,
  ContentImage,
  EducationEntry,
  ExperienceEntry,
  LeadershipEntry,
  Profile,
  Project,
  PublicationStatus,
  SkillGroup,
} from "@/lib/content/types";

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Invalid ${label}.`);
  }

  return value as Record<string, unknown>;
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new Error(`Invalid ${field}.`);
  }

  return value;
}

function optionalText(value: unknown, field: string): string | null {
  if (value === null) {
    return null;
  }

  return text(value, field);
}

function textList(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`Invalid ${field}.`);
  }

  return value;
}

function integer(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`Invalid ${field}.`);
  }

  return value;
}

function flag(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`Invalid ${field}.`);
  }

  return value;
}

function publicationStatus(value: unknown, field: string): PublicationStatus {
  if (value !== "draft" && value !== "published") {
    throw new Error(`Invalid ${field}.`);
  }

  return value;
}

function image(value: unknown, field: string): ContentImage {
  const row = record(value, field);

  const mapped: ContentImage = {
    id: text(row.id, `${field} id`),
    alt: text(row.alt, `${field} alt`),
  };

  if (row.src != null) {
    mapped.src = text(row.src, `${field} src`);
  }

  if (row.storagePath != null) {
    mapped.storagePath = text(row.storagePath, `${field} storagePath`);
  }

  return mapped;
}

function images(value: unknown): ContentImage[] {
  if (!Array.isArray(value)) {
    throw new Error("Invalid project images.");
  }

  return value.map((item, index) => image(item, `project image ${index}`));
}

function portrait(value: unknown): ContentImage | undefined {
  if (value === null) {
    return undefined;
  }

  return image(value, "portrait");
}

export function mapProject(value: unknown): Project {
  const row = record(value, "project");

  return {
    id: text(row.id, "project id"),
    slug: text(row.slug, "project slug"),
    title: text(row.title, "project title"),
    subtitle: text(row.subtitle, "project subtitle"),
    shortDescription: text(row.short_description, "project short description"),
    overview: textList(row.overview, "project overview"),
    problem: optionalText(row.problem, "project problem") ?? undefined,
    solution: optionalText(row.solution, "project solution") ?? undefined,
    stack: textList(row.stack, "project stack"),
    featuresLabel: text(row.features_label, "project features label"),
    features: textList(row.features, "project features"),
    challenges: textList(row.challenges, "project challenges"),
    learningsLabel: text(row.learnings_label, "project learnings label"),
    learnings: textList(row.learnings, "project learnings"),
    githubUrl: optionalText(row.github_url, "project github url"),
    liveUrl: optionalText(row.live_url, "project live url"),
    docsUrl: optionalText(row.docs_url, "project docs url"),
    images: images(row.images),
    startDate: optionalText(row.start_date, "project start date") ?? undefined,
    endDate: optionalText(row.end_date, "project end date") ?? undefined,
    cardMeta: optionalText(row.card_meta, "project card meta") ?? undefined,
    progressNote: optionalText(row.progress_note, "project progress note") ?? undefined,
    category: text(row.category, "project category"),
    indicators: textList(row.indicators, "project indicators"),
    status: publicationStatus(row.status, "project status"),
    featured: flag(row.featured, "project featured"),
    displayOrder: integer(row.display_order, "project display order"),
  };
}

export function mapExperience(value: unknown): ExperienceEntry {
  const row = record(value, "experience");

  return {
    id: text(row.id, "experience id"),
    organisation: text(row.organisation, "experience organisation"),
    role: text(row.role, "experience role"),
    employmentType: optionalText(row.employment_type, "experience employment type") ?? undefined,
    startDate: text(row.start_date, "experience start date"),
    endDate: optionalText(row.end_date, "experience end date") ?? undefined,
    description: optionalText(row.description, "experience description") ?? undefined,
    responsibilities: textList(row.responsibilities, "experience responsibilities"),
    achievements: textList(row.achievements, "experience achievements"),
    technologies: textList(row.technologies, "experience technologies"),
    status: publicationStatus(row.status, "experience status"),
    displayOrder: integer(row.display_order, "experience display order"),
  };
}

export function mapEducation(value: unknown): EducationEntry & { displayOrder: number } {
  const row = record(value, "education");

  return {
    id: text(row.id, "education id"),
    institution: text(row.institution, "education institution"),
    credential: text(row.credential, "education credential"),
    startDate: text(row.start_date, "education start date"),
    endDate: optionalText(row.end_date, "education end date") ?? undefined,
    coursework: textList(row.coursework, "education coursework"),
    status: publicationStatus(row.status, "education status"),
    displayOrder: integer(row.display_order, "education display order"),
  };
}

export function mapSkillGroup(value: unknown): SkillGroup & { displayOrder: number } {
  const row = record(value, "skill group");

  return {
    id: text(row.id, "skill group id"),
    label: text(row.label, "skill group label"),
    items: textList(row.items, "skill group items"),
    displayOrder: integer(row.display_order, "skill group display order"),
  };
}

export function mapAchievement(value: unknown): Achievement & { displayOrder: number } {
  const row = record(value, "achievement");

  return {
    id: text(row.id, "achievement id"),
    description: text(row.description, "achievement description"),
    status: publicationStatus(row.status, "achievement status"),
    displayOrder: integer(row.display_order, "achievement display order"),
  };
}

export function mapLeadership(value: unknown): LeadershipEntry {
  const row = record(value, "leadership");

  return {
    id: text(row.id, "leadership id"),
    organisation: text(row.organisation, "leadership organisation"),
    role: text(row.role, "leadership role"),
    startDate: text(row.start_date, "leadership start date"),
    endDate: optionalText(row.end_date, "leadership end date") ?? undefined,
    summary: optionalText(row.summary, "leadership summary") ?? undefined,
    contributions: textList(row.contributions, "leadership contributions"),
    status: publicationStatus(row.status, "leadership status"),
    displayOrder: integer(row.display_order, "leadership display order"),
  };
}

export function mapProfile(value: unknown): Profile {
  const row = record(value, "profile");

  return {
    name: text(row.name, "profile name"),
    role: text(row.role, "profile role"),
    institution: text(row.institution, "profile institution"),
    headline: text(row.headline, "profile headline"),
    introduction: textList(row.introduction, "profile introduction"),
    biography: textList(row.biography, "profile biography"),
    interests: textList(row.interests, "profile interests"),
    portrait: portrait(row.portrait),
  };
}

export function mapContact(value: unknown): ContactDetails {
  const row = record(value, "contact");

  return {
    title: text(row.title, "contact title"),
    line: text(row.line, "contact line"),
    note: text(row.note, "contact note"),
    email: text(row.email, "contact email"),
    linkedinUrl: optionalText(row.linkedin_url, "contact linkedin url") ?? undefined,
    githubUrl: optionalText(row.github_url, "contact github url") ?? undefined,
    resumeUrl: optionalText(row.resume_url, "contact resume url") ?? undefined,
  };
}

export function byDisplayOrder<T extends { displayOrder: number }>(items: readonly T[]): T[] {
  return [...items].sort((left, right) => left.displayOrder - right.displayOrder);
}

export function published<T extends { status: PublicationStatus }>(items: readonly T[]): T[] {
  return items.filter((item) => item.status === "published");
}
