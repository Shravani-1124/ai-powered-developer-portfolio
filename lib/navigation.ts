export type NavItem = {
  href: string;
  label: string;
};

export const primaryNav = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/projects", label: "Projects" },
  { href: "/experience", label: "Experience" },
  { href: "/contact", label: "Contact" },
] as const satisfies readonly NavItem[];

export const secondaryNav = [
  { href: "/education", label: "Education" },
  { href: "/skills", label: "Skills" },
] as const satisfies readonly NavItem[];

export function isCurrentPath(href: string, pathname: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}
