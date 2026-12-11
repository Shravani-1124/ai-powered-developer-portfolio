import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { cachedPortfolioRepository } from "../lib/content/cached-portfolio";
import { mapContact, mapProfile, mapProject } from "../lib/content/map";
import { localRepository } from "../lib/content/local-repository";
import { getPortfolio } from "../lib/content/repository";
import { isPublishableKey, portfolioSource } from "../lib/content/source";
import { createSupabaseReader, createSupabaseRepository, type ContentReader } from "../lib/content/supabase-repository";

const publishableKey = `sb_publishable_${"a".repeat(24)}`;
const secretKey = `sb_secret_${"b".repeat(24)}`;

function anonJwt(): string {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ role: "anon" })).toString("base64url");
  return `${header}.${payload}.sig`;
}

function serviceJwt(): string {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
  return `${header}.${payload}.sig`;
}

function projectRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "stocklens",
    slug: "stocklens",
    title: "StockLens",
    subtitle: "Analytics",
    short_description: "A platform.",
    overview: ["Overview."],
    problem: null,
    solution: null,
    stack: ["TypeScript"],
    features_label: "Key features",
    features: ["Charts."],
    challenges: [],
    learnings_label: "What I learned",
    learnings: ["APIs."],
    github_url: "https://github.com/example/stocklens",
    live_url: "https://stocklens.example",
    docs_url: "https://stocklens.example/docs",
    images: [],
    start_date: null,
    end_date: null,
    card_meta: "Full-stack",
    progress_note: null,
    category: "Fintech",
    indicators: [],
    status: "published",
    featured: true,
    display_order: 1,
    ...overrides,
  };
}

function reader(overrides: Partial<ContentReader> = {}): ContentReader {
  return {
    async projects() {
      return [];
    },
    async featuredProjects() {
      return [];
    },
    async projectBySlug() {
      return null;
    },
    async experience() {
      return [];
    },
    async education() {
      return [];
    },
    async skills() {
      return [];
    },
    async achievements() {
      return [];
    },
    async leadership() {
      return [];
    },
    async profile() {
      return null;
    },
    async contact() {
      return null;
    },
    ...overrides,
  };
}

describe("row mapping", () => {
  it("maps project links, nulls, and arrays", () => {
    const project = mapProject(projectRow());

    assert.equal(project.shortDescription, "A platform.");
    assert.deepEqual(project.stack, ["TypeScript"]);
    assert.equal(project.githubUrl, "https://github.com/example/stocklens");
    assert.equal(project.liveUrl, "https://stocklens.example");
    assert.equal(project.docsUrl, "https://stocklens.example/docs");
    assert.equal(project.problem, undefined);
    assert.deepEqual(project.images, []);
    assert.equal(project.displayOrder, 1);
  });

  it("keeps absent project URLs null", () => {
    const project = mapProject(
      projectRow({
        id: "double-pendulum",
        slug: "double-pendulum",
        github_url: null,
        live_url: null,
        docs_url: null,
        display_order: 5,
      }),
    );

    assert.equal(project.githubUrl, null);
    assert.equal(project.liveUrl, null);
    assert.equal(project.docsUrl, null);
  });

  it("maps a portrait and leaves a null portrait unset", () => {
    const withPortrait = mapProfile({
      name: "Ada",
      role: "Engineer",
      institution: "Example",
      headline: "Hello",
      introduction: ["Intro"],
      biography: ["Bio"],
      interests: ["Testing"],
      portrait: { id: "portrait", alt: "Ada", src: "/portrait.jpg", storagePath: "portraits/ada.jpg" },
    });
    const withoutPortrait = mapProfile({
      name: "Ada",
      role: "Engineer",
      institution: "Example",
      headline: "Hello",
      introduction: ["Intro"],
      biography: ["Bio"],
      interests: ["Testing"],
      portrait: null,
    });

    assert.equal(withPortrait.portrait?.storagePath, "portraits/ada.jpg");
    assert.equal(withoutPortrait.portrait, undefined);
  });

  it("maps contact nulls to omitted optional links", () => {
    const contact = mapContact({
      title: "Hello",
      line: "Line",
      note: "Note",
      email: "ada@example.com",
      linkedin_url: null,
      github_url: "https://github.com/example",
      resume_url: null,
    });

    assert.equal(contact.githubUrl, "https://github.com/example");
    assert.equal(contact.linkedinUrl, undefined);
    assert.equal(contact.resumeUrl, undefined);
  });

  it("rejects a project row with a broken image list", () => {
    assert.throws(() => mapProject(projectRow({ images: { id: "not-a-list" } })), /Invalid project images/);
  });
});

describe("published and draft filtering", () => {
  it("shows StockLens, chat, equity classification, and the double pendulum when they are published", async () => {
    const repository = createSupabaseRepository(
      reader({
        async projects() {
          return [
            projectRow({
              id: "double-pendulum",
              slug: "double-pendulum",
              title: "Double Pendulum Phase Space Visualiser",
              display_order: 5,
              images: [
                {
                  id: "tft",
                  alt: "Arduino-powered double pendulum phase-space visualisation running on a TFT display.",
                  src: "https://example.com/pendulum.png",
                },
              ],
            }),
            projectRow({
              id: "equity-classification",
              slug: "equity-classification",
              title: "Equity Classification",
              display_order: 4,
              images: [
                {
                  id: "dataset",
                  alt: "Distribution of 1,004 company records across investable and non-investable classes.",
                  src: "https://example.com/equity.png",
                },
              ],
            }),
            projectRow({
              id: "real-time-chat",
              slug: "real-time-chat",
              title: "Real-Time Chat Application",
              display_order: 3,
              images: [{ id: "chat", alt: "Chat conversation", src: "https://example.com/chat.png" }],
            }),
            projectRow(),
            projectRow({ id: "hidden", slug: "hidden", title: "Hidden draft", status: "draft", display_order: 0 }),
          ];
        },
      }),
    );

    const projects = await repository.getProjects();

    assert.deepEqual(
      projects.map((project) => project.title),
      [
        "StockLens",
        "Real-Time Chat Application",
        "Equity Classification",
        "Double Pendulum Phase Space Visualiser",
      ],
    );
  });

  it("requests only published rows for the public project list", async () => {
    const filters: string[][] = [];
    const query = {
      eq(column: string, value: string | boolean) {
        filters.push([`${column}=${String(value)}`]);
        return query;
      },
      order() {
        return Promise.resolve({ data: [], error: null });
      },
      maybeSingle() {
        return Promise.resolve({ data: null, error: null });
      },
    };
    const readerClient = {
      from() {
        return { select: () => query };
      },
    };

    await createSupabaseReader(readerClient).projects();

    assert.deepEqual(filters, [["status=published"]]);
  });

  it("returns published projects in display order and drops drafts", async () => {
    const repository = createSupabaseRepository(
      reader({
        async projects() {
          return [
            projectRow({ id: "later", slug: "later", display_order: 2, featured: false }),
            projectRow({ id: "draft", slug: "draft", status: "draft", display_order: 0 }),
            projectRow({ id: "first", slug: "first", display_order: 1, featured: false }),
          ];
        },
      }),
    );

    const projects = await repository.getProjects();

    assert.deepEqual(
      projects.map((project) => project.id),
      ["first", "later"],
    );
  });

  it("does not return a draft when it is requested by slug", async () => {
    const repository = createSupabaseRepository(
      reader({
        async projectBySlug() {
          return projectRow({ status: "draft" });
        },
      }),
    );

    assert.equal(await repository.getProject("stocklens"), undefined);
  });

  it("keeps only featured published projects", async () => {
    const repository = createSupabaseRepository(
      reader({
        async featuredProjects() {
          return [
            projectRow({ id: "plain", slug: "plain", featured: false, display_order: 1 }),
            projectRow({ id: "draft", slug: "draft", status: "draft", featured: true, display_order: 2 }),
            projectRow({ id: "chosen", slug: "chosen", featured: true, display_order: 3 }),
          ];
        },
      }),
    );

    const projects = await repository.getFeaturedProjects();

    assert.deepEqual(
      projects.map((project) => project.id),
      ["chosen"],
    );
  });

  it("throws when a configured read fails instead of returning an empty list", async () => {
    const repository = createSupabaseRepository(
      reader({
        async projects() {
          throw new Error("Could not read projects.");
        },
      }),
    );

    await assert.rejects(repository.getProjects(), /Could not read projects/);
  });

  it("throws when the profile row is missing", async () => {
    const repository = createSupabaseRepository(reader());

    await assert.rejects(repository.getProfile(), /Could not read profiles/);
  });
});

describe("local fallback", () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_PUBLISHABLE_KEY;

  afterEach(() => {
    if (previousUrl === undefined) {
      delete process.env.SUPABASE_URL;
    } else {
      process.env.SUPABASE_URL = previousUrl;
    }

    if (previousKey === undefined) {
      delete process.env.SUPABASE_PUBLISHABLE_KEY;
    } else {
      process.env.SUPABASE_PUBLISHABLE_KEY = previousKey;
    }
  });

  it("accepts a publishable key and a legacy anon JWT, and rejects secret keys", () => {
    assert.equal(isPublishableKey(publishableKey), true);
    assert.equal(isPublishableKey(anonJwt()), true);
    assert.equal(isPublishableKey(secretKey), false);
    assert.equal(isPublishableKey(serviceJwt()), false);
  });

  it("stays on the local repository unless both public variables are configured", () => {
    assert.equal(portfolioSource({}), "local");
    assert.equal(portfolioSource({ SUPABASE_URL: "https://example.supabase.co" }), "local");
    assert.equal(
      portfolioSource({
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_your_publishable_key",
      }),
      "local",
    );
    assert.throws(() => portfolioSource({ SUPABASE_PUBLISHABLE_KEY: publishableKey }), /SUPABASE_URL is required/);
    assert.throws(
      () =>
        portfolioSource({
          SUPABASE_URL: "https://example.supabase.co",
          SUPABASE_PUBLISHABLE_KEY: secretKey,
        }),
      /sb_publishable_ key or a legacy anon JWT/,
    );
    assert.equal(
      portfolioSource({
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: publishableKey,
      }),
      "supabase",
    );
  });

  it("returns the local adapter when the publishable key is absent", () => {
    delete process.env.SUPABASE_PUBLISHABLE_KEY;

    assert.equal(getPortfolio(), localRepository);
  });

  it("selects the cached Supabase adapter from the process environment", () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_PUBLISHABLE_KEY = publishableKey;

    assert.equal(getPortfolio(), cachedPortfolioRepository);
  });

  it("keeps an explicit Supabase environment on the uncached adapter", () => {
    const repository = getPortfolio({
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: publishableKey,
    });

    assert.notEqual(repository, cachedPortfolioRepository);
    assert.notEqual(repository, localRepository);
  });
});
