export type PortfolioSource = "local" | "supabase";

export type PortfolioEnv = {
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
};

const PLACEHOLDER_URL = "https://your-project-ref.supabase.co";
const PLACEHOLDER_PUBLISHABLE_KEY = "sb_publishable_your_publishable_key";
const PUBLISHABLE_PREFIX = "sb_publishable_";

function configured(value: string | undefined, placeholder: string): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed || trimmed === placeholder) {
    return "";
  }

  return trimmed;
}

function jwtRole(key: string): string | undefined {
  const payload = key.split(".")[1];

  if (!payload) {
    return undefined;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { role?: unknown };
    return typeof decoded.role === "string" ? decoded.role : undefined;
  } catch {
    return undefined;
  }
}

/** Accepts the current publishable key or a legacy anon JWT. Rejects secret keys. */
export function isPublishableKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) {
    return false;
  }

  if (key.startsWith(PUBLISHABLE_PREFIX)) {
    return /^[A-Za-z0-9_-]{20,}$/.test(key.slice(PUBLISHABLE_PREFIX.length));
  }

  return jwtRole(key) === "anon";
}

/**
 * Public reads use Supabase only when both the project URL and a publishable
 * key are set. The seed script's URL alone keeps the local TypeScript source.
 */
export function portfolioSource(env: PortfolioEnv): PortfolioSource {
  const url = configured(env.SUPABASE_URL, PLACEHOLDER_URL);
  const key = configured(env.SUPABASE_PUBLISHABLE_KEY, PLACEHOLDER_PUBLISHABLE_KEY);

  if (!key) {
    return "local";
  }

  if (!url) {
    throw new Error("SUPABASE_URL is required when SUPABASE_PUBLISHABLE_KEY is set.");
  }

  if (!isPublishableKey(key)) {
    throw new Error("SUPABASE_PUBLISHABLE_KEY must be an sb_publishable_ key or a legacy anon JWT.");
  }

  return "supabase";
}
