import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { adminAuthConfigured } from "@/lib/admin/access";
import { recoveryGrant, recoveryRedirectFailed, recoverySessionTokens, sanitizeAuthMessage } from "@/lib/auth/recovery";

type CookieToSet = { name: string; value: string; options: CookieOptions };

function failureRedirect(request: NextRequest) {
  const failure = new URL("/auth/update-password", request.url);
  failure.searchParams.set("error", "link");
  return NextResponse.redirect(failure);
}

function sessionClient(request: NextRequest, response: NextResponse) {
  const env = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
  };

  return createServerClient(env.SUPABASE_URL?.trim() ?? "", env.SUPABASE_PUBLISHABLE_KEY?.trim() ?? "", {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[], headers: Record<string, string>) {
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }

        for (const [name, value] of Object.entries(headers)) {
          response.headers.set(name, value);
        }
      },
    },
  });
}

function logConfirmationFailure(error: { name?: string; status?: number; code?: string; message?: string }) {
  console.error("[auth] recovery confirmation failed", {
    name: error.name ?? "Error",
    status: error.status ?? null,
    code: error.code ?? null,
    message: sanitizeAuthMessage(error.message ?? ""),
  });
}

function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  if (origin === request.nextUrl.origin) {
    return true;
  }

  return request.headers.get("sec-fetch-site") === "same-origin";
}

export async function GET(request: NextRequest) {
  const success = new URL("/auth/update-password", request.url);
  const env = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
  };

  if (!adminAuthConfigured(env)) {
    return failureRedirect(request);
  }

  const grant = recoveryGrant({
    code: request.nextUrl.searchParams.get("code"),
    tokenHash: request.nextUrl.searchParams.get("token_hash"),
    type: request.nextUrl.searchParams.get("type"),
  });

  if (grant.kind === "missing") {
    if (recoveryRedirectFailed(request.nextUrl)) {
      return failureRedirect(request);
    }

    const fragment = request.nextUrl.clone();
    fragment.pathname = "/auth/confirm/fragment";
    fragment.search = "";
    return NextResponse.rewrite(fragment);
  }

  const response = NextResponse.redirect(success);
  const supabase = sessionClient(request, response);
  const { error } =
    grant.kind === "code"
      ? await supabase.auth.exchangeCodeForSession(grant.code)
      : await supabase.auth.verifyOtp({ type: "recovery", token_hash: grant.tokenHash });

  if (error) {
    logConfirmationFailure(error);
    return failureRedirect(request);
  }

  return response;
}

export async function POST(request: NextRequest) {
  const env = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
  };

  if (!sameOrigin(request) || !adminAuthConfigured(env)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  let tokens: { accessToken: string; refreshToken: string } | null = null;

  try {
    tokens = recoverySessionTokens(await request.json());
  } catch {
    tokens = null;
  }

  if (!tokens) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true });
  const supabase = sessionClient(request, response);
  const { error } = await supabase.auth.setSession({
    access_token: tokens.accessToken,
    refresh_token: tokens.refreshToken,
  });

  if (error) {
    logConfirmationFailure(error);
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  return response;
}
