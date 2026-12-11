import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { achievements } from "../lib/content/data/achievements";
import { leadership } from "../lib/content/data/leadership";

describe("portfolio seed content", () => {
  it("keeps the existing leadership rows and adds Aavhan Coordinator once", () => {
    const ids = leadership.map((entry) => entry.id);
    assert.deepEqual(ids.slice(0, 2), ["silverscreen-convener", "silverscreen-mentor"]);
    assert.equal(new Set(ids).size, ids.length);

    const aavhan = leadership.find((entry) => entry.id === "aavhan-coordinator");
    assert.ok(aavhan);
    assert.equal(aavhan.organisation, "Aavhan, Institute Sports Council, IIT Bombay");
    assert.equal(aavhan.role, "Coordinator");
    assert.equal(aavhan.startDate, "January 2025");
    assert.equal(aavhan.endDate, "May 2025");
    assert.equal(aavhan.summary, undefined);
    assert.deepEqual(aavhan.contributions, [
      "Coordinated operations for a 3-day sports festival with 5,000+ attendees.",
      "Maintained the participant database.",
      "Outreach to colleges across India.",
      "Coordinated visiting institutions.",
      "Registration and onboarding.",
      "Hosted visiting teams.",
      "Logistics, scheduling, venue management and crowd operations.",
    ]);
    assert.equal(aavhan.status, "published");
    assert.equal(aavhan.displayOrder, 3);
  });

  it("keeps the existing achievements and appends the named activities", () => {
    assert.deepEqual(
      achievements.map((item) => item.id),
      [
        "extracurricular-inter-iit-cultural-meet",
        "extracurricular-film-101",
        "extracurricular-performing-arts-festival",
        "extracurricular-theatre-training",
        "extracurricular-insti-films-short-film-competition",
        "extracurricular-astronomia",
        "scholastic-jee-advanced",
        "scholastic-jee-main",
        "scholastic-comedk",
      ],
    );
    assert.equal(achievements.some((item) => ["inter-iit-gold", "insti-films", "nso-theatre"].includes(item.id)), false);
    assert.match(achievements[0]?.description ?? "", /Inter IIT Cultural Meet \(2024\)/);
    assert.match(achievements[1]?.description ?? "", /FILM 101 \(2024\)/);
    assert.match(achievements[2]?.description ?? "", /Performing Arts Festival \(2025\)/);
    assert.match(achievements[3]?.description ?? "", /Theatre Training — NSO, IIT Bombay \(2024–2025\)/);
    assert.match(achievements[4]?.description ?? "", /Insti Films Short Film Competition \(2024\)/);
    assert.match(achievements[5]?.description ?? "", /Astronomia — Astrophysics Quiz \(2026\)/);
    assert.match(achievements[6]?.description ?? "", /top 6%/);
    assert.match(achievements[7]?.description ?? "", /top 3%/);
    assert.match(achievements[8]?.description ?? "", /rank 206/);
    assert.ok(achievements.every((item) => item.status === "published"));
    assert.equal(new Set(achievements.map((item) => item.id)).size, achievements.length);

    const seed = readFileSync(new URL("../scripts/seed-portfolio.ts", import.meta.url), "utf8");
    assert.match(seed, /\.from\(entry\.table\)\.upsert\(entry\.rows, \{ onConflict: "id" \}\)/);
  });
});
