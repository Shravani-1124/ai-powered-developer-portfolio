import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { educationRecordId, educationWrite, parseEducationRecord } from "../lib/admin/education-draft";

const complete = {
  institution: "Indian Institute of Technology Bombay",
  credential: "B.Tech. in Engineering Physics",
  startDate: "2024",
  endDate: "Present",
  coursework: "Numerical Analysis\nQuantum Mechanics",
  displayOrder: "1",
  status: "published",
};

describe("education draft", () => {
  it("maps the education columns and splits coursework", () => {
    const parsed = parseEducationRecord(complete);

    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.equal(parsed.value.institution, "Indian Institute of Technology Bombay");
    assert.equal(parsed.value.credential, "B.Tech. in Engineering Physics");
    assert.equal(parsed.value.endDate, "Present");
    assert.deepEqual(parsed.value.coursework, ["Numerical Analysis", "Quantum Mechanics"]);
    assert.equal(parsed.value.displayOrder, 1);
    assert.equal(parsed.value.status, "published");

    const write = educationWrite("iit-bombay", parsed.value);
    assert.equal(write.id, "iit-bombay");
    assert.equal(write.start_date, "2024");
    assert.equal(write.end_date, "Present");
    assert.deepEqual(write.coursework, ["Numerical Analysis", "Quantum Mechanics"]);
  });

  it("rejects a missing institution, a bad status, and an id reserved by the new-education route", () => {
    assert.equal(parseEducationRecord({ ...complete, institution: "  " }).ok, false);
    assert.equal(parseEducationRecord({ ...complete, status: "archived" }).ok, false);
    assert.equal(educationRecordId("New"), null);
    assert.equal(educationRecordId("Indian Institute of Technology Bombay"), "indian-institute-of-technology-bombay");
  });

  it("keeps an existing id when the institution changes", () => {
    const parsed = parseEducationRecord({ ...complete, institution: "Another Institute", endDate: "" });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const write = educationWrite("iit-bombay", parsed.value);
    assert.equal(write.id, "iit-bombay");
    assert.equal(write.institution, "Another Institute");
    assert.equal(write.end_date, null);
  });
});

describe("education mutations", () => {
  it("uses the admin session and the portfolio cache, and never the service role", () => {
    const actions = readFileSync(new URL("../app/admin/education-actions.ts", import.meta.url), "utf8");
    const store = readFileSync(new URL("../lib/admin/education.ts", import.meta.url), "utf8");
    const source = actions + store;

    assert.match(store, /getAdminAccess/);
    assert.match(store, /updateTag\("portfolio"\)/);
    assert.match(store, /createSessionClient/);
    assert.match(store, /from\("education"\)/);
    assert.doesNotMatch(source, /SUPABASE_SERVICE_ROLE_KEY|createBrowserClient/);
  });
});
