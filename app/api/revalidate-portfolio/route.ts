import { revalidateTag } from "next/cache";
import {
  PORTFOLIO_CACHE_TAG,
  PORTFOLIO_REVALIDATE_HEADER,
  portfolioRevalidateAuthorized,
} from "@/lib/content/revalidate-portfolio";

export async function POST(request: Request) {
  const authorized = portfolioRevalidateAuthorized(
    request.headers.get(PORTFOLIO_REVALIDATE_HEADER),
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  if (!authorized) {
    return new Response(null, { status: 401 });
  }

  revalidateTag(PORTFOLIO_CACHE_TAG, { expire: 0 });
  return new Response(null, { status: 204 });
}
