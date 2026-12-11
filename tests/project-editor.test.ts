import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { mergeProjectWrite, parseProjectDraft, type StoredProjectFields } from "../lib/admin/project-draft";

const complete = {
  title: "Stock Lens",
  slug: "stock-lens",
  subtitle: "A market notebook.",
  category: "Product",
  shortDescription: "A short summary.",
  overview: "First paragraph.\n\nSecond paragraph.",
  stack: "TypeScript\nNext.js",
  githubUrl: "https://github.com/example/stock-lens",
  liveUrl: "",
  docsUrl: "https://example.com/docs",
  displayOrder: "2",
  status: "published",
};

const stored: StoredProjectFields = {
  id: "stocklens",
  problem: "The existing problem.",
  solution: "The existing solution.",
  features_label: "Key features",
  features: ["Kept feature"],
  challenges: ["Kept challenge"],
  learnings_label: "What I learned",
  learnings: ["Kept learning"],
  start_date: "2024",
  end_date: null,
  card_meta: "2024",
  progress_note: null,
  indicators: ["Shipped"],
  featured: true,
};

describe("project draft", () => {
  it("accepts a complete draft and splits the description and technologies", () => {
    const parsed = parseProjectDraft(complete);

    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.deepEqual(parsed.value.overview, ["First paragraph.", "Second paragraph."]);
    assert.deepEqual(parsed.value.stack, ["TypeScript", "Next.js"]);
    assert.equal(parsed.value.liveUrl, null);
    assert.equal(parsed.value.displayOrder, 2);
    assert.equal(parsed.value.status, "published");
  });

  it("rejects a missing title, a reserved slug, a bad slug, and a bad URL", () => {
    assert.equal(parseProjectDraft({ ...complete, title: "  " }).ok, false);
    assert.equal(parseProjectDraft({ ...complete, slug: "new" }).ok, false);
    assert.equal(parseProjectDraft({ ...complete, slug: "Stock Lens" }).ok, false);
    assert.equal(parseProjectDraft({ ...complete, githubUrl: "github.com/example" }).ok, false);
  });

  it("keeps case-study fields and replaces the overview", () => {
    const parsed = parseProjectDraft(complete);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const write = mergeProjectWrite(stored, parsed.value);

    assert.equal(write.id, "stocklens");
    assert.equal(write.problem, "The existing problem.");
    assert.deepEqual(write.features, ["Kept feature"]);
    assert.deepEqual(write.learnings, ["Kept learning"]);
    assert.equal(write.featured, true);
    assert.deepEqual(write.overview, ["First paragraph.", "Second paragraph."]);
    assert.equal(write.slug, "stock-lens");
    assert.equal("images" in write, false);
  });
});

describe("project mutations", () => {
  it("uses the admin session and the portfolio cache, and never the service role", () => {
    const actions = readFileSync(new URL("../app/admin/project-actions.ts", import.meta.url), "utf8");
    const store = readFileSync(new URL("../lib/admin/projects.ts", import.meta.url), "utf8");
    const form = readFileSync(new URL("../components/admin/projects/project-form.tsx", import.meta.url), "utf8");
    const list = readFileSync(new URL("../components/admin/projects/project-list.tsx", import.meta.url), "utf8");
    const source = actions + store + form + list;

    assert.match(store, /getAdminAccess/);
    assert.match(store, /updateTag\("portfolio"\)/);
    assert.match(store, /createSessionClient/);
    assert.doesNotMatch(source, /storage\.from|thumbnail|project-image/);
    assert.doesNotMatch(source, /SUPABASE_SERVICE_ROLE_KEY|createBrowserClient/);
  });
});
