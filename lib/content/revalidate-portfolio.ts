import { timingSafeEqual } from "node:crypto";

export const PORTFOLIO_CACHE_TAG = "portfolio";
export const PORTFOLIO_REVALIDATE_HEADER = "x-portfolio-revalidate";
export const LOCAL_PORTFOLIO_REVALIDATE_URL = "http://127.0.0.1:3000/api/revalidate-portfolio";

/** Compares the seed credential without throwing on length mismatches. */
export function portfolioRevalidateAuthorized(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) {
    return false;
  }

  const left = Buffer.from(provided);
  const right = Buffer.from(expected);

  if (left.length !== right.length) {
    return false;
  }

  return timingSafeEqual(left, right);
}

/**
 * Asks the running Next.js server to drop the published portfolio cache.
 * A stopped server returns false. The credential is sent only as a header.
 */
export async function refreshPublishedPortfolioCache(secret: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2000);

  try {
    const response = await fetchImpl(LOCAL_PORTFOLIO_REVALIDATE_URL, {
      method: "POST",
      headers: { [PORTFOLIO_REVALIDATE_HEADER]: secret },
      signal: controller.signal,
    });

    return response.status === 204;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
