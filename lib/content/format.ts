import type { ContactDetails, EducationEntry, ExperienceEntry, LeadershipEntry, Project, TimelineView } from "@/lib/content/types";

export type ContactItem = {
  id: string;
  term: string;
  detail: string;
  href?: string;
};

function formatPeriod(startDate?: string, endDate?: string): string {
  if (startDate && endDate) {
    return `${startDate} – ${endDate}`;
  }

  return startDate ?? endDate ?? "";
}

export function projectMeta(project: Project): string {
  const period = formatPeriod(project.startDate, project.endDate);

  if (period) {
    return period;
  }

  return project.cardMeta ?? project.progressNote ?? project.category;
}

export type ProjectLink = {
  id: string;
  label: string;
  href: string;
};

function presentUrl(href: string | null | undefined): href is string {
  return typeof href === "string" && href.length > 0;
}

/** Attributes for addresses that leave this site. Mail links stay in the same tab. */
export function externalAnchorProps(href: string): { target?: "_blank"; rel?: "noopener noreferrer" } {
  if (href.startsWith("http://") || href.startsWith("https://")) {
    return { target: "_blank", rel: "noopener noreferrer" };
  }

  return {};
}

export function projectLinks(project: Project): readonly ProjectLink[] {
  const candidates = [
    { id: `${project.id}-github`, label: "View Source", href: project.githubUrl },
    { id: `${project.id}-demo`, label: "Live Demo", href: project.liveUrl },
    { id: `${project.id}-docs`, label: "API Docs", href: project.docsUrl },
  ];

  return candidates.filter((link): link is ProjectLink => presentUrl(link.href));
}

function datedLabel(period: string, extra?: string): string {
  return [period, extra].filter(Boolean).join(" · ");
}

export function experienceToTimeline(entries: readonly ExperienceEntry[]): readonly TimelineView[] {
  return entries.map((entry) => ({
    id: entry.id,
    dates: datedLabel(formatPeriod(entry.startDate, entry.endDate), entry.employmentType),
    title: entry.role,
    organization: entry.organisation,
    detail: entry.description,
    lists: [
      { id: `${entry.id}-responsibilities`, items: entry.responsibilities },
      { id: `${entry.id}-achievements`, label: "Achievements", items: entry.achievements },
      { id: `${entry.id}-technologies`, label: "Technologies", items: entry.technologies },
    ].filter((list) => list.items.length > 0),
  }));
}

export function educationToTimeline(entries: readonly EducationEntry[]): readonly TimelineView[] {
  return entries.map((entry) => ({
    id: entry.id,
    dates: formatPeriod(entry.startDate, entry.endDate),
    title: entry.credential,
    organization: entry.institution,
    lists:
      entry.coursework.length > 0
        ? [{ id: `${entry.id}-coursework`, label: "Relevant coursework", items: entry.coursework }]
        : [],
  }));
}

export function leadershipToTimeline(entries: readonly LeadershipEntry[]): readonly TimelineView[] {
  return entries.map((entry) => ({
    id: entry.id,
    dates: formatPeriod(entry.startDate, entry.endDate),
    title: entry.role,
    organization: entry.organisation,
    detail: entry.summary,
    lists:
      entry.contributions.length > 0
        ? [{ id: `${entry.id}-contributions`, items: entry.contributions }]
        : [],
  }));
}

export function contactItems(contact: ContactDetails): readonly ContactItem[] {
  return [
    { id: "email", term: "Email", detail: contact.email, href: `mailto:${contact.email}` },
    {
      id: "linkedin",
      term: "LinkedIn",
      detail: contact.linkedinUrl ?? "Link to be added",
      href: contact.linkedinUrl,
    },
    {
      id: "github",
      term: "GitHub",
      detail: contact.githubUrl ?? "Link to be added",
      href: contact.githubUrl,
    },
    {
      id: "resume",
      term: "Resume",
      detail: contact.resumeUrl ?? "PDF to be added",
      href: contact.resumeUrl,
    },
  ];
}

