export type NavItem = {
  href: string;
  label: string;
};

export const primaryNav = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/experience", label: "Experience" },
  { href: "/contact", label: "Contact" },
] as const satisfies readonly NavItem[];

export const profileSections = [
  {
    href: "/#skills",
    label: "Skills",
    description: "Programming, frameworks, tools and creative software.",
  },
  {
    href: "/#leadership",
    label: "Leadership",
    description: "Institute roles with SilverScreen, IIT Bombay.",
  },
  {
    href: "/#achievements",
    label: "Achievements",
    description: "Filmmaking, theatre and cultural work at IIT Bombay.",
  },
  {
    href: "/#education",
    label: "Education",
    description: "B.Tech. in Engineering Physics at IIT Bombay.",
  },
] as const;

export function isCurrentPath(href: string, pathname: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}
