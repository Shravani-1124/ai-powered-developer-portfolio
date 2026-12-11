import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { exampleQuestions } from "../lib/assistant/examples";
import { primaryNav, profileSections } from "../lib/navigation";

describe("homepage information architecture", () => {
  it("keeps a four-item primary navigation and sends about home", () => {
    assert.deepEqual(
      primaryNav.map((item) => item.label),
      ["Home", "Projects", "Experience", "Contact"],
    );
    assert.deepEqual(
      primaryNav.map((item) => item.href),
      ["/", "/projects", "/experience", "/contact"],
    );

    const config = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
    assert.match(config, /source:\s*"\/about"/);
    assert.match(config, /destination:\s*"\/"/);
    assert.equal(readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8").includes('href: "/about"'), false);
  });

  it("places profile sections and the assistant on the homepage", () => {
    const page = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");

    assert.deepEqual(
      profileSections.map((section) => section.href),
      ["/#skills", "/#leadership", "/#achievements", "/#education"],
    );
    assert.match(page, /id="skills"/);
    assert.match(page, /id="leadership"/);
    assert.match(page, /id="achievements"/);
    assert.match(page, /id="education"/);
    assert.match(page, /PortfolioAssistant/);
    assert.ok(page.indexOf("About me") < page.indexOf("<PortfolioAssistant"));
    assert.ok(page.indexOf("<PortfolioAssistant") < page.indexOf("Selected projects"));
  });

  it("uses the four example questions for the homepage assistant", () => {
    assert.deepEqual(exampleQuestions, [
      "Tell me about my AI projects",
      "What is StockLens?",
      "What technologies do I work with?",
      "Tell me about my leadership experience",
    ]);

    const assistant = readFileSync(new URL("../components/home/portfolio-assistant.tsx", import.meta.url), "utf8");
    assert.match(assistant, /Curious about my work\?/);
    assert.match(assistant, /Your AI portfolio assistant/);
    assert.match(assistant, /Ask my AI assistant about my projects, experience, skills and journey at IIT Bombay\./);
    assert.match(assistant, /onClick=\{\(\) => void ask\(question\)\}/);
  });
});
