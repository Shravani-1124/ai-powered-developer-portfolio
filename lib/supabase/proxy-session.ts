import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { adminAuthConfigured } from "@/lib/admin/access";

/**
 * Refreshes the admin session cookie. This is not the authorization check.
 * Protected pages decide access after validating the user and admin membership.
 */
export async function updateAdminSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const env = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
  };

  if (!adminAuthConfigured(env)) {
    return response;
  }

  const url = env.SUPABASE_URL?.trim() ?? "";
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }

        response = NextResponse.next({ request });

        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }

        for (const [name, value] of Object.entries(headers)) {
          response.headers.set(name, value);
        }
      },
    },
  });

  await supabase.auth.getUser();

  return response;
}
