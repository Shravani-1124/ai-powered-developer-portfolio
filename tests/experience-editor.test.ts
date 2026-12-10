import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { experienceRecordId, experienceWrite, parseExperienceDraft } from "../lib/admin/experience-draft";

const complete = {
  organisation: "TuriLabs",
  role: "AI Engineer Intern",
  employmentType: "Internship",
  startDate: "Summer 2026",
  endDate: "",
  description: "Contributed to AI research.",
  responsibilities: "Explored AI technologies.\nTranslated research into prototypes.",
  achievements: "Shipped a prototype.",
  technologies: "Python\nPyTorch",
  displayOrder: "1",
  status: "published",
};

describe("experience draft", () => {
  it("maps the experience columns and splits line lists", () => {
    const parsed = parseExperienceDraft(complete);

    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.equal(parsed.value.organisation, "TuriLabs");
    assert.equal(parsed.value.employmentType, "Internship");
    assert.equal(parsed.value.endDate, null);
    assert.deepEqual(parsed.value.responsibilities, ["Explored AI technologies.", "Translated research into prototypes."]);
    assert.deepEqual(parsed.value.achievements, ["Shipped a prototype."]);
    assert.deepEqual(parsed.value.technologies, ["Python", "PyTorch"]);
    assert.equal(parsed.value.displayOrder, 1);
    assert.equal(parsed.value.status, "published");

    const write = experienceWrite("turilabs", parsed.value);
    assert.equal(write.id, "turilabs");
    assert.equal(write.employment_type, "Internship");
    assert.equal(write.end_date, null);
    assert.equal(write.start_date, "Summer 2026");
  });

  it("rejects a missing organization, a bad status, and an id that would collide with the new-experience route", () => {
    assert.equal(parseExperienceDraft({ ...complete, organisation: "  " }).ok, false);
    assert.equal(parseExperienceDraft({ ...complete, status: "archived" }).ok, false);
    assert.equal(experienceRecordId("New", ""), null);
    assert.equal(experienceRecordId("TuriLabs", "AI Engineer Intern"), "turilabs-ai-engineer-intern");
  });

  it("keeps an existing id when the organization changes", () => {
    const parsed = parseExperienceDraft({ ...complete, organisation: "Another Lab" });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.equal(experienceWrite("turilabs", parsed.value).id, "turilabs");
    assert.equal(experienceWrite("turilabs", parsed.value).organisation, "Another Lab");
  });
});

describe("experience mutations", () => {
  it("uses the admin session and the portfolio cache, and never the service role", () => {
    const actions = readFileSync(new URL("../app/admin/experience-actions.ts", import.meta.url), "utf8");
    const store = readFileSync(new URL("../lib/admin/experience.ts", import.meta.url), "utf8");
    const source = actions + store;

    assert.match(store, /getAdminAccess/);
    assert.match(store, /updateTag\("portfolio"\)/);
    assert.match(store, /createSessionClient/);
    assert.match(store, /from\("experience"\)/);
    assert.doesNotMatch(source, /SUPABASE_SERVICE_ROLE_KEY|createBrowserClient/);
  });
});
