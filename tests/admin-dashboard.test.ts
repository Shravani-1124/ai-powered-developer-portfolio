import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  adminCounts,
  adminNav,
  isAdminDashboardPath,
  isAdminNavCurrent,
  mapRecentItem,
  recentAdminItems,
} from "../lib/admin/sections";

describe("admin dashboard navigation", () => {
  it("lists every management section and keeps the sign-in page on the public frame", () => {
    assert.deepEqual(
      adminNav.map((item) => item.label),
      ["Profile", "Projects", "Experience", "Education", "Skills", "Achievements", "Leadership", "Settings"],
    );
    assert.equal(isAdminDashboardPath("/admin"), true);
    assert.equal(isAdminDashboardPath("/admin/projects"), true);
    assert.equal(isAdminDashboardPath("/admin/login"), false);
    assert.equal(isAdminNavCurrent("/admin", "/admin/projects", true), false);
    assert.equal(isAdminNavCurrent("/admin/projects", "/admin/projects", false), true);
  });
});

describe("admin dashboard records", () => {
  it("keeps published counts only for tables that have a status", () => {
    const counts = adminCounts(
      { projects: 5, experience: 1, education: 1, skills: 4, achievements: 3, leadership: 2 },
      { projects: 4, experience: 1, education: 1, achievements: 2, leadership: 2 },
    );

    assert.equal(counts.find((count) => count.slug === "projects")?.published, 4);
    assert.equal(counts.find((count) => count.slug === "skills")?.published, null);
    assert.equal(counts.find((count) => count.slug === "skills")?.total, 4);
  });

  it("orders recent records by update time and drops incomplete rows", () => {
    const older = mapRecentItem("projects", {
      id: "stocklens",
      title: "StockLens",
      detail: "Finance",
      status: "published",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    const newer = mapRecentItem("experience", {
      id: "role-1",
      title: "Developer",
      detail: "Lab",
      status: "draft",
      updatedAt: "2026-06-01T00:00:00.000Z",
    });

    assert.equal(mapRecentItem("projects", { id: "missing-title", updatedAt: "2026-01-01T00:00:00.000Z" }), null);
    assert.ok(older);
    assert.ok(newer);
    assert.deepEqual(
      recentAdminItems([older, newer]).map((item) => item.id),
      ["role-1", "stocklens"],
    );
    assert.equal(newer.href, "/admin/experience");
  });
});

describe("admin dashboard boundaries", () => {
  it("reads through the session client and does not use the service-role key", () => {
    const dashboard = readFileSync("lib/admin/dashboard.ts", "utf8");
    const shell = readFileSync("components/admin/admin-shell.tsx", "utf8");

    assert.match(dashboard, /createSessionClient/);
    assert.match(shell, /signOut/);
    assert.doesNotMatch(`${dashboard}\n${shell}`, /SUPABASE_SERVICE_ROLE_KEY|createBrowserClient/);
  });
});
