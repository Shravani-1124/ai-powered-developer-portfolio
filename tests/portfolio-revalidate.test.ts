import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  LOCAL_PORTFOLIO_REVALIDATE_URL,
  PORTFOLIO_REVALIDATE_HEADER,
  portfolioRevalidateAuthorized,
  refreshPublishedPortfolioCache,
} from "../lib/content/revalidate-portfolio";

const secret = "seed-credential";

describe("portfolio cache refresh", () => {
  it("accepts only the full server credential", () => {
    assert.equal(portfolioRevalidateAuthorized(secret, secret), true);
    assert.equal(portfolioRevalidateAuthorized(`${secret}x`, secret), false);
    assert.equal(portfolioRevalidateAuthorized(secret.slice(0, -1), secret), false);
    assert.equal(portfolioRevalidateAuthorized(null, secret), false);
    assert.equal(portfolioRevalidateAuthorized(secret, undefined), false);
    assert.equal(portfolioRevalidateAuthorized("", secret), false);
  });

  it("treats a stopped site server as a skipped refresh", async () => {
    const unreachable = refreshPublishedPortfolioCache(secret, async () => {
      throw new Error("connect ECONNREFUSED");
    });
    const rejected = refreshPublishedPortfolioCache(secret, async () => new Response(null, { status: 401 }));
    const accepted = refreshPublishedPortfolioCache(secret, async (url, init) => {
      assert.equal(url, LOCAL_PORTFOLIO_REVALIDATE_URL);
      assert.equal(init?.method, "POST");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get(PORTFOLIO_REVALIDATE_HEADER), secret);
      return new Response(null, { status: 204 });
    });

    assert.equal(await unreachable, false);
    assert.equal(await rejected, false);
    assert.equal(await accepted, true);
  });

  it("expires the published portfolio tag and does not record the credential", () => {
    const route = readFileSync(new URL("../app/api/revalidate-portfolio/route.ts", import.meta.url), "utf8");
    const seed = readFileSync(new URL("../scripts/seed-portfolio.ts", import.meta.url), "utf8");
    const cache = readFileSync(new URL("../lib/content/cached-portfolio.ts", import.meta.url), "utf8");

    assert.match(route, /revalidateTag\(PORTFOLIO_CACHE_TAG, \{ expire: 0 \}\)/);
    assert.match(seed, /refreshPublishedPortfolioCache\(key\)/);
    assert.match(cache, /cacheTag\("portfolio"\)/);
    assert.match(cache, /cacheLife\("hours"\)/);
    assert.doesNotMatch(`${route}\n${seed}`, /console\.(log|error|info|debug)\([^)]*key/);
  });
});
