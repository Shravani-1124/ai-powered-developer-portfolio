import { cachedPortfolioRepository } from "@/lib/content/cached-portfolio";
import { localRepository } from "@/lib/content/local-repository";
import { portfolioSource, type PortfolioEnv } from "@/lib/content/source";
import { createSupabaseRepositoryFromClient } from "@/lib/content/supabase-repository";
import { createPublicSupabaseClient } from "@/lib/supabase/server";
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
 * Read methods return published entries only.
 * The process environment selects cached Supabase reads. An explicit environment
 * stays uncached so tests can exercise the repository without the Next cache.
 */
export type PortfolioRepository = {
  getProfile(): Promise<Profile>;
  getContact(): Promise<ContactDetails>;
  getFeaturedProjects(): Promise<readonly Project[]>;
  getProjects(): Promise<readonly Project[]>;
  getProject(slug: string): Promise<Project | undefined>;
  getExperience(): Promise<readonly ExperienceEntry[]>;
  getEducation(): Promise<readonly EducationEntry[]>;
  getSkills(): Promise<readonly SkillGroup[]>;
  getAchievements(): Promise<readonly Achievement[]>;
  getLeadership(): Promise<readonly LeadershipEntry[]>;
};

export function getPortfolio(env?: PortfolioEnv): PortfolioRepository {
  const sourceEnv = env ?? {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
  };

  if (portfolioSource(sourceEnv) === "local") {
    return localRepository;
  }

  if (!env) {
    return cachedPortfolioRepository;
  }

  return createSupabaseRepositoryFromClient(createPublicSupabaseClient(sourceEnv));
}
