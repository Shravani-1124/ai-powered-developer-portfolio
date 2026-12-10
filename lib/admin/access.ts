import { portfolioSource, type PortfolioEnv } from "@/lib/content/source";

export type AdminAccess = "unconfigured" | "anonymous" | "forbidden" | "admin";

export type AdminLookup = {
  configured: boolean;
  userId: string | null;
  sessionMissing: boolean;
  sessionFailed: boolean;
  adminMembership: boolean;
  membershipFailed: boolean;
};

/** The same public server variables that select the Supabase portfolio. A secret key is rejected. */
export function adminAuthConfigured(env: PortfolioEnv): boolean {
  try {
    return portfolioSource(env) === "supabase";
  } catch {
    return false;
  }
}

/**
 * Anonymous visitors are not admins. A signed-in user is an admin only when
 * admin membership was confirmed. A failed lookup throws instead of allowing access.
 */
export function decideAdminAccess(lookup: AdminLookup): AdminAccess {
  if (!lookup.configured) {
    return "unconfigured";
  }

  if (lookup.sessionFailed || lookup.membershipFailed) {
    throw new Error("Could not verify admin access.");
  }

  if (lookup.sessionMissing || !lookup.userId) {
    return "anonymous";
  }

  return lookup.adminMembership ? "admin" : "forbidden";
}
