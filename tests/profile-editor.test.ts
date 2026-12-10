import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { parseProfileDraft } from "../lib/admin/profile-draft";

const complete = {
  name: "Sai Shravani",
  role: "AI + Full-stack Developer",
  headline: "A headline.",
  location: "IIT Bombay",
  introduction: "First paragraph.\n\nSecond paragraph.",
  biography: "About paragraph.",
  interests: "Machine learning\n\nWriting",
  email: "24b1825@iitb.ac.in",
  githubUrl: "https://github.com/example",
  linkedinUrl: "",
  resumeUrl: "https://example.com/resume",
  education: [
    {
      id: "iit-bombay",
      credential: "B.Tech. in Engineering Physics",
      institution: "Indian Institute of Technology Bombay",
      startDate: "2024",
      endDate: "",
    },
  ],
};

describe("profile editor draft", () => {
  it("maps the existing profile and contact fields without inventing extra text", () => {
    const parsed = parseProfileDraft(complete);

    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.deepEqual(parsed.value.introduction, ["First paragraph.", "Second paragraph."]);
    assert.deepEqual(parsed.value.biography, ["About paragraph."]);
    assert.deepEqual(parsed.value.interests, ["Machine learning", "Writing"]);
    assert.equal(parsed.value.location, "IIT Bombay");
    assert.equal(parsed.value.linkedinUrl, null);
    assert.equal(parsed.value.resumeUrl, "https://example.com/resume");
    assert.equal(parsed.value.education[0]?.endDate, null);
  });

  it("rejects a missing name, an invalid link, and a rewritten education id", () => {
    assert.equal(parseProfileDraft({ ...complete, name: "  " }).ok, false);
    assert.equal(parseProfileDraft({ ...complete, githubUrl: "github.com/example" }).ok, false);
    assert.equal(parseProfileDraft({ ...complete, education: [{ ...complete.education[0], id: "../other" }] }).ok, false);
  });
});

describe("profile editor storage boundary", () => {
  it("saves profile text through the admin session without uploading a photograph", () => {
    const action = readFileSync(new URL("../app/admin/profile-actions.ts", import.meta.url), "utf8");
    const store = readFileSync(new URL("../lib/admin/profile.ts", import.meta.url), "utf8");

    assert.match(action, /getAdminAccess/);
    assert.match(action, /updateTag\("portfolio"\)/);
    assert.match(store, /createSessionClient/);
    assert.doesNotMatch(action + store, /SUPABASE_SERVICE_ROLE_KEY|createBrowserClient|storage\.from/);
  });
});
