import type {
  Achievement,
  ContactDetails,
  EducationEntry,
  ExperienceEntry,
  LeadershipEntry,
  Profile,
  Project,
  PublicationStatus,
  SkillGroup,
} from "@/lib/content/types";

/**
 * Future private admin writes. This module is still type-only.
 * Do not import it from a public page. Authentication lives in lib/supabase/session.ts.
 * The dashboard can read records. These writes stay unimplemented.
 */
export type PortfolioAdmin = {
  listProjects(): Promise<readonly Project[]>;
  saveProject(project: Project): Promise<void>;
  deleteProject(id: string): Promise<void>;
  setProjectStatus(id: string, status: PublicationStatus): Promise<void>;
  listExperience(): Promise<readonly ExperienceEntry[]>;
  saveExperience(entry: ExperienceEntry): Promise<void>;
  deleteExperience(id: string): Promise<void>;
  listEducation(): Promise<readonly EducationEntry[]>;
  saveEducation(entry: EducationEntry): Promise<void>;
  deleteEducation(id: string): Promise<void>;
  listLeadership(): Promise<readonly LeadershipEntry[]>;
  saveLeadership(entry: LeadershipEntry): Promise<void>;
  deleteLeadership(id: string): Promise<void>;
  saveSkills(groups: readonly SkillGroup[]): Promise<void>;
  listAchievements(): Promise<readonly Achievement[]>;
  saveAchievement(item: Achievement): Promise<void>;
  deleteAchievement(id: string): Promise<void>;
  saveProfile(profile: Profile): Promise<void>;
  saveContact(contact: ContactDetails): Promise<void>;
};
