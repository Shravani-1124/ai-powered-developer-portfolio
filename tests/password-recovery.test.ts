import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  passwordRecoveryRedirect,
  recoveryConfirmLocation,
  recoveryEmailFailure,
  recoveryGrant,
  recoveryHashGrant,
  recoverySessionTokens,
  requestOrigin,
  sanitizeAuthMessage,
  validatePasswordChoice,
} from "../lib/auth/recovery";
import { recoveryHashFallback } from "../lib/auth/recovery-fragment";

describe("password recovery redirects", () => {
  it("sends recovery email links to the server confirm route", () => {
    assert.equal(passwordRecoveryRedirect("http://localhost:3000"), "http://localhost:3000/auth/confirm");
    assert.equal(passwordRecoveryRedirect("https://portfolio.example"), "https://portfolio.example/auth/confirm");
  });

  it("builds an origin only from the forwarded host and protocol", () => {
    const headers = new Headers({
      host: "localhost:3000",
      "x-forwarded-host": "portfolio.example",
      "x-forwarded-proto": "https",
    });

    assert.equal(requestOrigin(headers), "https://portfolio.example");
    assert.equal(requestOrigin(new Headers({ host: "localhost:3000" })), "http://localhost:3000");
    assert.equal(requestOrigin(new Headers({ host: "bad host" })), null);
  });

  it("forwards a homepage or update-page recovery code to the confirm route", () => {
    assert.equal(
      recoveryConfirmLocation("http://localhost:3000/?code=recovery-code"),
      "/auth/confirm?code=recovery-code",
    );
    assert.equal(
      recoveryConfirmLocation("http://localhost:3000/auth/update-password?code=recovery-code"),
      "/auth/confirm?code=recovery-code",
    );
    assert.equal(recoveryConfirmLocation("http://localhost:3000/"), null);
    assert.equal(recoveryConfirmLocation("http://localhost:3000/auth/confirm?code=recovery-code"), null);
    assert.equal(
      recoveryConfirmLocation("http://localhost:3000/?error=access_denied&error_code=otp_expired"),
      "/auth/update-password?error=link",
    );
  });

  it("forwards a recovery token hash and ignores other token types", () => {
    assert.equal(
      recoveryConfirmLocation("http://localhost:3000/?token_hash=hash-value&type=recovery"),
      "/auth/confirm?token_hash=hash-value&type=recovery",
    );
    assert.equal(recoveryConfirmLocation("http://localhost:3000/?token_hash=hash-value&type=signup"), null);
  });
});

describe("recovery session grant", () => {
  it("prefers the PKCE code and otherwise accepts a recovery token hash", () => {
    assert.deepEqual(recoveryGrant({ code: "recovery-code", tokenHash: "hash-value", type: "recovery" }), {
      kind: "code",
      code: "recovery-code",
    });
    assert.deepEqual(recoveryGrant({ tokenHash: "hash-value", type: "recovery" }), {
      kind: "otp",
      tokenHash: "hash-value",
    });
    assert.deepEqual(recoveryGrant({}), { kind: "missing" });
  });
});

describe("default recovery link", () => {
  it("accepts a recovery fragment and rejects a short token", () => {
    const accessToken = "a".repeat(24);
    const refreshToken = "b".repeat(24);
    assert.deepEqual(recoveryHashGrant(`#access_token=${accessToken}&refresh_token=${refreshToken}&type=recovery`), {
      kind: "session",
      accessToken,
      refreshToken,
    });
    assert.equal(recoveryHashGrant("#error=access_denied&error_code=otp_expired").kind, "error");
    assert.equal(recoveryHashGrant("").kind, "ignore");
    assert.equal(recoverySessionTokens({ accessToken: "short", refreshToken }), null);
    assert.deepEqual(recoverySessionTokens({ accessToken, refreshToken }), { accessToken, refreshToken });
  });

  it("asks the confirm page to leave when the fragment is empty", () => {
    assert.equal(recoveryHashFallback("/auth/confirm"), "/auth/update-password?error=link");
    assert.equal(recoveryHashFallback("/"), undefined);
  });
});

describe("recovery email errors", () => {
  it("names the email rate limit and removes addresses from the log text", () => {
    const failure = recoveryEmailFailure({
      name: "AuthApiError",
      status: 429,
      code: "over_email_send_rate_limit",
      message: "email rate limit exceeded for owner@example.com https://project.supabase.co/recover?token=secret",
    });

    assert.equal(failure.category, "rate_limit");
    assert.match(failure.userMessage, /Wait about an hour/);
    assert.equal(sanitizeAuthMessage(failure.safeMessage), failure.safeMessage);
    assert.doesNotMatch(failure.safeMessage, /owner@example.com|https:|token/);
  });

  it("separates a rejected redirect from a delivery failure", () => {
    assert.equal(
      recoveryEmailFailure({ status: 400, code: "validation_failed", message: "redirect_to is not allowed" }).category,
      "redirect",
    );
    assert.equal(
      recoveryEmailFailure({ status: 500, code: "unexpected_failure", message: "Error sending recovery email" }).category,
      "delivery",
    );
    assert.equal(recoveryEmailFailure({ status: 400, message: "something else" }).category, "unknown");
  });
});

describe("password update validation", () => {
  it("rejects a short password and a mismatched confirmation", () => {
    assert.deepEqual(validatePasswordChoice("short", "short"), { ok: false, error: "Use at least 8 characters." });
    assert.deepEqual(validatePasswordChoice("long-enough", "different"), {
      ok: false,
      error: "The passwords do not match.",
    });
    assert.deepEqual(validatePasswordChoice("long-enough", "long-enough"), { ok: true });
  });
});

describe("recovery implementation boundaries", () => {
  it("exchanges the recovery session on the server and does not read the service-role key", () => {
    const confirm = readFileSync("app/auth/confirm/route.ts", "utf8");
    const actions = readFileSync("app/auth/actions.ts", "utf8");
    const form = readFileSync("app/auth/update-password/update-password-form.tsx", "utf8");
    const forwarder = readFileSync("components/auth/recovery-hash-forwarder.tsx", "utf8");

    assert.match(confirm, /exchangeCodeForSession/);
    assert.match(confirm, /verifyOtp/);
    assert.match(confirm, /setSession/);
    assert.match(confirm, /response\.cookies\.set/);
    assert.match(actions, /recoveryRedirectTo/);
    assert.match(actions, /resetPasswordForEmail/);
    assert.match(actions, /updateUser\(\{ password/);
    assert.match(actions, /redirect\("\/admin\/login\?reset=success"\)/);
    assert.doesNotMatch(`${confirm}\n${actions}\n${form}\n${forwarder}`, /SUPABASE_SERVICE_ROLE_KEY|signUp|createBrowserClient/);
  });
});
