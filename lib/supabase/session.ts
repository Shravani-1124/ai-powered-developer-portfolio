import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { adminAuthConfigured, decideAdminAccess, type AdminAccess } from "@/lib/admin/access";

type SessionError = { name?: string; status?: number; message?: string } | null;

function sessionIsMissing(error: SessionError, userId: string | null): boolean {
  if (userId) {
    return false;
  }

  if (!error) {
    return true;
  }

  if (error.name === "AuthSessionMissingError") {
    return true;
  }

  return error.name === "AuthApiError" && (error.status === 400 || error.status === 401);
}

/**
 * Cookie session for admin routes. Uses the publishable key.
 * The service-role key is never read here.
 */
export async function createSessionClient(options?: { recoveryRedirectTo?: string }) {
  if (typeof window !== "undefined") {
    throw new Error("The admin session client can only be created on the server.");
  }

  const env = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
  };

  if (!adminAuthConfigured(env)) {
    throw new Error("Admin sign-in is not configured.");
  }

  const url = env.SUPABASE_URL?.trim() ?? "";
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
  const cookieStore = await cookies();
  const recoveryRedirectTo = options?.recoveryRedirectTo;

  return createServerClient(url, key, {
    global: recoveryRedirectTo
      ? {
          fetch(input, init) {
            const target = input instanceof Request ? input.url : input instanceof URL ? input.href : String(input);

            if (!target.includes("/recover")) {
              return fetch(input, init);
            }

            const headers = new Headers(init?.headers);
            headers.set("redirect_to", recoveryRedirectTo);
            return fetch(input, { ...init, headers });
          },
        }
      : undefined,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. The admin proxy refreshes the session.
        }
      },
    },
  });
}

export async function getAdminAccess(): Promise<AdminAccess> {
  const env = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
  };

  if (!adminAuthConfigured(env)) {
    return "unconfigured";
  }

  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.getUser();
  const userId = data.user?.id ?? null;
  const sessionMissing = sessionIsMissing(error, userId);
  const sessionFailed = Boolean(error) && !sessionMissing;

  let adminMembership = false;
  let membershipFailed = false;

  if (userId && !sessionFailed) {
    const membership = await supabase.from("admin_users").select("user_id").eq("user_id", userId).maybeSingle();
    membershipFailed = Boolean(membership.error);
    adminMembership = Boolean(membership.data);
  }

  return decideAdminAccess({
    configured: true,
    userId,
    sessionMissing,
    sessionFailed,
    adminMembership,
    membershipFailed,
  });
}
