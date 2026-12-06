import type { LabeledText, Project, SkillGroup, TimelineEntry } from "@/lib/content/types";

/**
 * Milestone 1 copy. Every string is a label for missing personal information.
 * Milestone 2 replaces this module with validated markdown; pages should keep
 * reading through the functions below.
 */

const projects: readonly Project[] = [
  {
    slug: "project-one",
    title: "Project title",
    summary: "Summary placeholder",
    year: "Year placeholder",
    problem: "Problem placeholder",
    contribution: "Contribution placeholder",
    stack: "Stack placeholder",
    architecture: "Architecture placeholder",
    challenges: "Challenges placeholder",
    status: "Status placeholder",
    links: "Link placeholder",
    tags: [
      { id: "project-one-tag-1", label: "Tag placeholder" },
      { id: "project-one-tag-2", label: "Tag placeholder" },
    ],
  },
  {
    slug: "project-two",
    title: "Second project title",
    summary: "Summary placeholder",
    year: "Year placeholder",
    problem: "Problem placeholder",
    contribution: "Contribution placeholder",
    stack: "Stack placeholder",
    architecture: "Architecture placeholder",
    challenges: "Challenges placeholder",
    status: "Status placeholder",
    links: "Link placeholder",
    tags: [{ id: "project-two-tag-1", label: "Tag placeholder" }],
  },
];

export const about = {
  biography: [
    { id: "bio-1", label: "Biography placeholder." },
    { id: "bio-2", label: "Biography placeholder." },
  ] as const satisfies readonly LabeledText[],
  interests: [
    { id: "interest-1", label: "Interest placeholder" },
    { id: "interest-2", label: "Interest placeholder" },
  ] as const satisfies readonly LabeledText[],
};

export const experience: readonly TimelineEntry[] = [
  {
    id: "experience-1",
    title: "Role placeholder",
    organization: "Organization placeholder",
    dates: "Dates placeholder",
    detail: "Responsibility placeholder.",
  },
  {
    id: "experience-2",
    title: "Role placeholder",
    organization: "Organization placeholder",
    dates: "Dates placeholder",
    detail: "Responsibility placeholder.",
  },
];

export const education: readonly TimelineEntry[] = [
  {
    id: "education-1",
    title: "Credential placeholder",
    organization: "Institution placeholder",
    dates: "Dates placeholder",
    detail: "Note placeholder.",
  },
];

export const skills: readonly SkillGroup[] = [
  {
    id: "languages",
    label: "Languages",
    items: [{ id: "language-1", label: "Skill placeholder" }],
  },
  {
    id: "frameworks",
    label: "Frameworks",
    items: [{ id: "framework-1", label: "Skill placeholder" }],
  },
  {
    id: "tools",
    label: "Tools",
    items: [{ id: "tool-1", label: "Skill placeholder" }],
  },
];

export const contactChannels = [
  { id: "email", term: "Email", detail: "Email placeholder" },
  { id: "location", term: "Location", detail: "Location placeholder" },
  { id: "profiles", term: "Profiles", detail: "Link placeholder" },
] as const;

export function getProjects(): readonly Project[] {
  return projects;
}

export function getProject(slug: string): Project | undefined {
  return projects.find((project) => project.slug === slug);
}
