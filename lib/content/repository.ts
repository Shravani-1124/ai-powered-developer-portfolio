import { localRepository } from "@/lib/content/local-repository";
import type {
  Achievement,
  ContactDetails,
  EducationEntry,
  ExperienceEntry,
  LeadershipEntry,
  Profile,
  Project,
  SkillGroup,
} from "@/lib/content/types";

/**
 * Public read API. Pages use this contract.
 * A future Supabase adapter can replace the local implementation.
 * Read methods return published entries only.
 */
export type PortfolioRepository = {
  getProfile(): Profile;
  getContact(): ContactDetails;
  getFeaturedProjects(): readonly Project[];
  getProjects(): readonly Project[];
  getProject(slug: string): Project | undefined;
  getExperience(): readonly ExperienceEntry[];
  getEducation(): readonly EducationEntry[];
  getSkills(): readonly SkillGroup[];
  getAchievements(): readonly Achievement[];
  getLeadership(): readonly LeadershipEntry[];
};

export function getPortfolio(): PortfolioRepository {
  return localRepository;
}
