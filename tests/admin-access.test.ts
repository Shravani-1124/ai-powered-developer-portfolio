import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { adminAuthConfigured, decideAdminAccess, type AdminLookup } from "../lib/admin/access";

const configured: AdminLookup = {
  configured: true,
  userId: "user-1",
  sessionMissing: false,
  sessionFailed: false,
  adminMembership: true,
  membershipFailed: false,
};

describe("admin access decisions", () => {
  it("keeps an anonymous visitor out", () => {
    assert.equal(
      decideAdminAccess({
        ...configured,
        userId: null,
        sessionMissing: true,
        adminMembership: false,
      }),
      "anonymous",
    );
  });

  it("refuses a signed-in user who is not an admin", () => {
    assert.equal(decideAdminAccess({ ...configured, adminMembership: false }), "forbidden");
  });

  it("allows a signed-in user with confirmed admin membership", () => {
    assert.equal(decideAdminAccess(configured), "admin");
  });

  it("does not treat a missing session as an admin when membership is true", () => {
    assert.equal(
      decideAdminAccess({
        ...configured,
        userId: null,
        sessionMissing: true,
      }),
      "anonymous",
    );
  });

  it("throws when the session or membership lookup fails", () => {
    assert.throws(() => decideAdminAccess({ ...configured, sessionFailed: true }), /Could not verify admin access/);
    assert.throws(() => decideAdminAccess({ ...configured, membershipFailed: true }), /Could not verify admin access/);
  });

  it("stays closed when the publishable key is missing or is a secret", () => {
    assert.equal(adminAuthConfigured({}), false);
    assert.equal(
      adminAuthConfigured({
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: `sb_secret_${"b".repeat(24)}`,
      }),
      false,
    );
    assert.equal(
      adminAuthConfigured({
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: `sb_publishable_${"a".repeat(24)}`,
      }),
      true,
    );
  });
});

describe("admin database policies", () => {
  const sql = readFileSync("supabase/migrations/20261208140000_portfolio_schema.sql", "utf8");

  it("keeps admin membership behind a definer function and published reads public", () => {
    assert.match(sql, /create table public\.admin_users/);
    assert.match(sql, /security definer/);
    assert.match(sql, /set search_path = public/);
    assert.match(sql, /grant execute on function public\.is_admin\(\) to authenticated/);
    assert.match(sql, /using \(status = 'published'\)/);
    assert.match(sql, /with check \(public\.is_admin\(\)\)/);
    assert.doesNotMatch(sql, /for insert\s+to anon/);
    assert.doesNotMatch(sql, /signUp|signup/);
  });

  it("does not grant content writes to anonymous users", () => {
    const writeGrants = sql
      .split("\n")
      .filter((line) => line.startsWith("grant insert, update, delete"));

    assert.ok(writeGrants.length > 0);
    assert.equal(writeGrants.some((line) => line.includes("anon")), false);
  });
});

describe("admin routes do not offer public registration", () => {
  it("has no signup action", () => {
    const actions = readFileSync("app/admin/actions.ts", "utf8");

    assert.doesNotMatch(actions, /signUp/);
    assert.match(actions, /signInWithPassword/);
  });
});
