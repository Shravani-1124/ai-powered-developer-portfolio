export type Project = {
  slug: string;
  title: string;
  summary: string;
  year: string;
  problem: string;
  contribution: string;
  stack: string;
  architecture: string;
  challenges: string;
  status: string;
  links: string;
  tags: readonly LabeledText[];
};

export type ProjectSummary = Pick<Project, "slug" | "title" | "summary" | "year" | "links" | "tags">;

export type TimelineEntry = {
  id: string;
  title: string;
  organization: string;
  dates: string;
  detail: string;
};

export type LabeledText = {
  id: string;
  label: string;
};

export type SkillGroup = {
  id: string;
  label: string;
  items: readonly LabeledText[];
};
