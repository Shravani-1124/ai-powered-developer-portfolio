export type PublicationStatus = "draft" | "published";

export type ContentImage = {
  id: string;
  alt: string;
  src?: string;
  storagePath?: string;
};

export type Project = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  shortDescription: string;
  overview: readonly string[];
  problem?: string;
  solution?: string;
  stack: readonly string[];
  featuresLabel: string;
  features: readonly string[];
  challenges?: readonly string[];
  learningsLabel: string;
  learnings: readonly string[];
  /** Public repository. Omit, or set `null`, to hide View Source. */
  githubUrl?: string | null;
  /** Deployed site. Omit, or set `null`, to hide Live Demo. */
  liveUrl?: string | null;
  /** API reference. Omit, or set `null`, to hide API Docs. */
  docsUrl?: string | null;
  images: readonly ContentImage[];
  startDate?: string;
  endDate?: string;
  /** Mono line used when the project has no date range. */
  cardMeta?: string;
  /** Public progress note, such as "In development". Separate from publication status. */
  progressNote?: string;
  category: string;
  indicators?: readonly string[];
  status: PublicationStatus;
  featured: boolean;
  displayOrder: number;
};

export type ExperienceEntry = {
  id: string;
  organisation: string;
  role: string;
  employmentType?: string;
  startDate: string;
  endDate?: string;
  description?: string;
  responsibilities: readonly string[];
  achievements: readonly string[];
  technologies: readonly string[];
  status: PublicationStatus;
  displayOrder: number;
};

export type EducationEntry = {
  id: string;
  institution: string;
  credential: string;
  startDate: string;
  endDate?: string;
  coursework: readonly string[];
  status: PublicationStatus;
};

export type SkillGroup = {
  id: string;
  label: string;
  items: readonly string[];
};

export type Achievement = {
  id: string;
  description: string;
  status: PublicationStatus;
};

export type LeadershipEntry = {
  id: string;
  organisation: string;
  role: string;
  startDate: string;
  endDate?: string;
  summary?: string;
  contributions: readonly string[];
  status: PublicationStatus;
  displayOrder: number;
};

export type Profile = {
  name: string;
  role: string;
  institution: string;
  headline: string;
  introduction: readonly string[];
  biography: readonly string[];
  interests: readonly string[];
  portrait?: ContentImage;
};

export type ContactDetails = {
  title: string;
  line: string;
  note: string;
  email: string;
  linkedinUrl?: string;
  githubUrl?: string;
  resumeUrl?: string;
};

export type TimelineList = {
  id: string;
  label?: string;
  items: readonly string[];
};

/** Display shape for the shared timeline list. Mappers in format.ts produce it. */
export type TimelineView = {
  id: string;
  dates: string;
  title: string;
  organization: string;
  detail?: string;
  lists: readonly TimelineList[];
};
