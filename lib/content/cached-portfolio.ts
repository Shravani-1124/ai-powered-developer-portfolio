import { cacheLife, cacheTag } from "next/cache";
import { createSupabaseRepositoryFromClient } from "@/lib/content/supabase-repository";
import type { PortfolioRepository } from "@/lib/content/repository";
import { createPublicSupabaseClient } from "@/lib/supabase/server";

/**
 * Published portfolio reads for the public site.
 * The cache stores the mapped result of a successful query. A thrown read is
 * not retained, so the next request tries the database again. The portfolio
 * tag is expired by admin saves and by the seed script.
 */
function publishedPortfolio() {
  return createSupabaseRepositoryFromClient(
    createPublicSupabaseClient({
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
    }),
  );
}

export async function getCachedProfile() {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");

  return publishedPortfolio().getProfile();
}

export async function getCachedContact() {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");

  return publishedPortfolio().getContact();
}

export async function getCachedFeaturedProjects() {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");

  return publishedPortfolio().getFeaturedProjects();
}

export async function getCachedProjects() {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");

  return publishedPortfolio().getProjects();
}

export async function getCachedProject(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");

  return publishedPortfolio().getProject(slug);
}

export async function getCachedExperience() {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");

  return publishedPortfolio().getExperience();
}

export async function getCachedEducation() {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");

  return publishedPortfolio().getEducation();
}

export async function getCachedSkills() {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");

  return publishedPortfolio().getSkills();
}

export async function getCachedAchievements() {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");

  return publishedPortfolio().getAchievements();
}

export async function getCachedLeadership() {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");

  return publishedPortfolio().getLeadership();
}

export const cachedPortfolioRepository: PortfolioRepository = {
  getProfile: getCachedProfile,
  getContact: getCachedContact,
  getFeaturedProjects: getCachedFeaturedProjects,
  getProjects: getCachedProjects,
  getProject: getCachedProject,
  getExperience: getCachedExperience,
  getEducation: getCachedEducation,
  getSkills: getCachedSkills,
  getAchievements: getCachedAchievements,
  getLeadership: getCachedLeadership,
};
