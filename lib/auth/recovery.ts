const CONFIRM_PATH = "/auth/confirm";

export type RecoveryGrant =
  | { kind: "code"; code: string }
  | { kind: "otp"; tokenHash: string }
  | { kind: "missing" };

export function passwordRecoveryRedirect(origin: string): string {
  return new URL(CONFIRM_PATH, origin).toString();
}

export function requestOrigin(headerStore: { get(name: string): string | null }): string | null {
  const host = (headerStore.get("x-forwarded-host")?.split(",")[0] ?? headerStore.get("host") ?? "").trim();
  const proto = (headerStore.get("x-forwarded-proto")?.split(",")[0] ?? "http").trim();

  if (!host || /[\s/]/.test(host) || (proto !== "http" && proto !== "https")) {
    return null;
  }

  return `${proto}://${host}`;
}

/** Moves a recovery landing on another path to the server confirm route. The confirm route itself is left alone. */
export function recoveryConfirmLocation(requestUrl: string): string | null {
  const url = new URL(requestUrl);
  const grant = recoveryGrant({
    code: url.searchParams.get("code"),
    tokenHash: url.searchParams.get("token_hash"),
    type: url.searchParams.get("type"),
  });

  if (url.pathname === CONFIRM_PATH) {
    return null;
  }

  if (grant.kind === "missing") {
    if (url.pathname !== "/auth/update-password" && recoveryRedirectFailed(url)) {
      return "/auth/update-password?error=link";
    }

    return null;
  }

  const next = new URL(CONFIRM_PATH, url.origin);

  if (grant.kind === "code") {
    next.searchParams.set("code", grant.code);
  } else {
    next.searchParams.set("token_hash", grant.tokenHash);
    next.searchParams.set("type", "recovery");
  }

  return `${next.pathname}${next.search}`;
}

export function recoveryGrant(params: {
  code?: string | null;
  tokenHash?: string | null;
  type?: string | null;
}): RecoveryGrant {
  const code = params.code?.trim() ?? "";
  const tokenHash = params.tokenHash?.trim() ?? "";

  if (code) {
    return { kind: "code", code };
  }

  if (params.type === "recovery" && tokenHash) {
    return { kind: "otp", tokenHash };
  }

  return { kind: "missing" };
}

/** A Supabase verify error uses both error and error_code, in the query for PKCE and in the fragment for implicit. */
export function recoveryRedirectFailed(url: URL): boolean {
  return Boolean(url.searchParams.get("error") && url.searchParams.get("error_code"));
}

export type RecoveryHashGrant =
  | { kind: "session"; accessToken: string; refreshToken: string }
  | { kind: "error" }
  | { kind: "ignore" };

/** Reads the fragment Supabase appends when the default recovery link uses the implicit redirect. */
export function recoveryHashGrant(hash: string): RecoveryHashGrant {
  const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const accessToken = params.get("access_token") ?? "";
  const refreshToken = params.get("refresh_token") ?? "";

  if (params.get("type") === "recovery" && isSessionToken(accessToken) && isSessionToken(refreshToken)) {
    return { kind: "session", accessToken, refreshToken };
  }

  if (params.get("error") || params.get("error_code")) {
    return { kind: "error" };
  }

  return { kind: "ignore" };
}

export function isSessionToken(value: string): boolean {
  return value.length >= 20 && value.length <= 8192 && /^[\x21-\x7E]+$/.test(value);
}

export function recoverySessionTokens(body: unknown): { accessToken: string; refreshToken: string } | null {
  if (!body || typeof body !== "object") {
    return null;
  }

  const candidate = body as { accessToken?: unknown; refreshToken?: unknown };

  if (typeof candidate.accessToken !== "string" || typeof candidate.refreshToken !== "string") {
    return null;
  }

  if (!isSessionToken(candidate.accessToken) || !isSessionToken(candidate.refreshToken)) {
    return null;
  }

  return { accessToken: candidate.accessToken, refreshToken: candidate.refreshToken };
}

export type AuthFailureDetails = {
  name?: string;
  status?: number | null;
  code?: string | null;
  message?: string | null;
};

export type RecoveryEmailFailure = {
  category: "rate_limit" | "redirect" | "delivery" | "email" | "captcha" | "unknown";
  userMessage: string;
  safeMessage: string;
};

/** Removes addresses, links, and credentials before an auth error is written to the server log. */
export function sanitizeAuthMessage(message: string): string {
  return message
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/sb_(?:publishable|secret)_[A-Za-z0-9_-]+/g, "[key]")
    .replace(/eyJ[A-Za-z0-9_-]{10,}/g, "[jwt]")
    .slice(0, 300);
}

/** Classifies a failed recovery-email request without repeating the raw provider response to the visitor. */
export function recoveryEmailFailure(error: AuthFailureDetails): RecoveryEmailFailure {
  const code = error.code ?? "";
  const status = error.status ?? 0;
  const message = error.message ?? "";
  const lower = message.toLowerCase();
  const safeMessage = sanitizeAuthMessage(message);

  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    status === 429 ||
    lower.includes("rate limit")
  ) {
    return {
      category: "rate_limit",
      userMessage: "Too many recovery emails were sent. Wait about an hour, then try once.",
      safeMessage,
    };
  }

  if (lower.includes("redirect")) {
    return {
      category: "redirect",
      userMessage: "This site is not allowed to receive recovery links.",
      safeMessage,
    };
  }

  if (code === "email_address_invalid" || (lower.includes("invalid") && lower.includes("email"))) {
    return {
      category: "email",
      userMessage: "Enter a valid email address.",
      safeMessage,
    };
  }

  if (code === "captcha_failed" || lower.includes("captcha")) {
    return {
      category: "captcha",
      userMessage: "Recovery could not be verified. Try again.",
      safeMessage,
    };
  }

  if (code === "unexpected_failure" || lower.includes("smtp") || lower.includes("error sending") || (status >= 500 && status <= 599)) {
    return {
      category: "delivery",
      userMessage: "The recovery email could not be delivered. Try again later.",
      safeMessage,
    };
  }

  return {
    category: "unknown",
    userMessage: "Could not send a recovery email.",
    safeMessage,
  };
}

export function validatePasswordChoice(
  password: string,
  confirmation: string,
): { ok: true } | { ok: false; error: string } {
  if (password.length < 8) {
    return { ok: false, error: "Use at least 8 characters." };
  }

  if (password !== confirmation) {
    return { ok: false, error: "The passwords do not match." };
  }

  return { ok: true };
}
