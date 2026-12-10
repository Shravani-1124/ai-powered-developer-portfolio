import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PROFILE_PORTRAIT_SRC, displayedPortrait } from "../lib/content/profile-portrait";

describe("profile photograph", () => {
  it("uses the saved portrait when one exists and the local photograph otherwise", () => {
    assert.deepEqual(displayedPortrait(null, "Sai Shravani"), {
      src: PROFILE_PORTRAIT_SRC,
      alt: "Sai Shravani",
    });
    assert.deepEqual(displayedPortrait({ src: "https://example.com/portrait.jpg", alt: "Sai Shravani" }, "Sai Shravani"), {
      src: "https://example.com/portrait.jpg",
      alt: "Sai Shravani",
    });
  });
});
