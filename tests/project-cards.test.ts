import assert from "node:assert/strict";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import { ProjectCard } from "../components/ui/ProjectCard";
import { ProjectDetail } from "../components/ui/ProjectDetail";
import { ProjectList } from "../components/ui/ProjectList";
import { projects } from "../lib/content/data/projects";
import type { Project } from "../lib/content/types";

const titles = [
  "StockLens",
  "Personal Developer Portfolio",
  "Real-Time Chat Application",
  "Equity Classification",
  "Double Pendulum Phase Space Visualiser",
];

function markup(element: ReactElement): string {
  return renderToStaticMarkup(element);
}

describe("text-only project cards", () => {
  it("shows the five published projects without images", () => {
    const html = markup(createElement(ProjectList, { projects }));

    assert.equal((html.match(/<article/g) ?? []).length, titles.length);
    assert.doesNotMatch(html, /<img|aspect-video|Image to be added/);

    for (const project of projects) {
      assert.ok(html.includes(project.title));
      assert.ok(html.includes(project.category));
      assert.ok(html.includes(project.subtitle));
      assert.ok(html.includes(project.shortDescription));
      for (const technology of project.stack) {
        assert.ok(html.includes(technology));
      }
      if (project.githubUrl) assert.ok(html.includes(project.githubUrl));
      if (project.liveUrl) assert.ok(html.includes(project.liveUrl));
      if (project.startDate) assert.ok(html.includes(project.startDate));
      if (project.endDate) assert.ok(html.includes(project.endDate));
    }
  });

  it("leaves stored image data out of the card and the case study", () => {
    const project: Project = {
      ...projects[0],
      images: [
        {
          id: "stored",
          alt: "Stored chart that must stay off the page",
          src: "https://cdn.example/projects/stocklens.png",
          storagePath: "projects/11111111-1111-4111-8111-111111111111.png",
        },
      ],
    };
    const card = markup(createElement(ProjectCard, { project, index: 0 }));
    const detail = markup(createElement(ProjectDetail, { project }));

    for (const html of [card, detail]) {
      assert.ok(html.includes(project.title));
      assert.equal(html.includes("cdn.example"), false);
      assert.equal(html.includes("Stored chart"), false);
      assert.doesNotMatch(html, /<img|aspect-video|<figure/);
    }

    assert.ok(card.includes(project.shortDescription));
    assert.ok(detail.includes(project.overview[0]));
    assert.ok(detail.includes("View Source"));
    assert.ok(detail.includes("Live Demo"));
  });
});
