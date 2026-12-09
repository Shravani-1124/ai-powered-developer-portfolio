import { achievements } from "@/lib/content/data/achievements";
import { contact } from "@/lib/content/data/contact";
import { education } from "@/lib/content/data/education";
import { experience } from "@/lib/content/data/experience";
import { leadership } from "@/lib/content/data/leadership";
import { profile } from "@/lib/content/data/profile";
import { projects } from "@/lib/content/data/projects";
import { skills } from "@/lib/content/data/skills";
import type { PortfolioRepository } from "@/lib/content/repository";
import type { PublicationStatus } from "@/lib/content/types";

function isPublished(status: PublicationStatus): boolean {
  return status === "published";
}

function byDisplayOrder<T extends { displayOrder: number }>(items: readonly T[]): T[] {
  return [...items].sort((left, right) => left.displayOrder - right.displayOrder);
}

const publishedProjects = byDisplayOrder(projects.filter((project) => isPublished(project.status)));

export const localRepository: PortfolioRepository = {
  async getProfile() {
    return profile;
  },
  async getContact() {
    return contact;
  },
  async getFeaturedProjects() {
    return publishedProjects.filter((project) => project.featured);
  },
  async getProjects() {
    return publishedProjects;
  },
  async getProject(slug: string) {
    return publishedProjects.find((project) => project.slug === slug);
  },
  async getExperience() {
    return byDisplayOrder(experience.filter((entry) => isPublished(entry.status)));
  },
  async getEducation() {
    return education.filter((entry) => isPublished(entry.status));
  },
  async getSkills() {
    return skills;
  },
  async getAchievements() {
    return achievements.filter((item) => item.status === "published");
  },
  async getLeadership() {
    return byDisplayOrder(leadership.filter((entry) => isPublished(entry.status)));
  },
};
