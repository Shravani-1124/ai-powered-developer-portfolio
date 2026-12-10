import { NextResponse, type NextRequest } from "next/server";
import { recoveryConfirmLocation, recoveryGrant, recoveryRedirectFailed } from "@/lib/auth/recovery";
import { updateAdminSession } from "@/lib/supabase/proxy-session";

export async function proxy(request: NextRequest) {
  if (request.method === "GET" && request.nextUrl.pathname === "/auth/confirm") {
    const grant = recoveryGrant({
      code: request.nextUrl.searchParams.get("code"),
      tokenHash: request.nextUrl.searchParams.get("token_hash"),
      type: request.nextUrl.searchParams.get("type"),
    });

    if (grant.kind === "missing" && !recoveryRedirectFailed(request.nextUrl)) {
      const fragment = request.nextUrl.clone();
      fragment.pathname = "/auth/confirm/fragment";
      fragment.search = "";
      return NextResponse.rewrite(fragment);
    }
  }

  const recoveryLocation = recoveryConfirmLocation(request.url);

  if (recoveryLocation) {
    return NextResponse.redirect(new URL(recoveryLocation, request.url));
  }

  if (request.nextUrl.pathname === "/admin" || request.nextUrl.pathname.startsWith("/admin/")) {
    return updateAdminSession(request);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/admin", "/admin/:path*", "/auth/update-password", "/auth/confirm"],
};
