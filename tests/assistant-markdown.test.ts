import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import { AssistantMarkdown } from "../components/assistant/assistant-markdown";
import { parseAssistantMarkdown } from "../lib/assistant/markdown";

function html(text: string): string {
  return renderToStaticMarkup(createElement(AssistantMarkdown, { text }));
}

describe("assistant markdown", () => {
  it("renders markdown links and bare urls as new-tab anchors", () => {
    const text = "The notes are on [GitHub](https://github.com/Shravani-1124) and https://example.com/portfolio/very-long-path.";
    const markup = html(text);

    assert.match(
      markup,
      /<a href="https:\/\/github\.com\/Shravani-1124" target="_blank" rel="noopener noreferrer"/,
    );
    assert.match(markup, />GitHub</);
    assert.match(markup, /<a href="https:\/\/example\.com\/portfolio\/very-long-path" target="_blank" rel="noopener noreferrer"/);
    assert.match(markup, /wrap-anywhere/);
    assert.equal(parseAssistantMarkdown(text).some((block) => block.type === "paragraph"), true);
  });

  it("leaves malformed and unsafe urls as text", () => {
    const text = [
      "[run](javascript:alert(1))",
      "[page](data:text/html,hi)",
      "[broken](not a url)",
      "[space](https://example.com/a b)",
      "javascript:alert(1)",
    ].join("\n");
    const markup = html(text);

    assert.doesNotMatch(markup, /<a\b/i);
    assert.doesNotMatch(markup, /href=/i);
    assert.match(markup, /\[run\]\(javascript:alert\(1\)\)/);
    assert.match(markup, /\[broken\]\(not a url\)/);
    assert.match(markup, /javascript:alert\(1\)/);
  });

  it("renders ordinary text without adding links or markup", () => {
    const markup = html("Engineering Physics at IIT Bombay.");

    assert.match(markup, /<p[^>]*>Engineering Physics at IIT Bombay\.<\/p>/);
    assert.doesNotMatch(markup, /<a\b|<strong\b|<em\b|<code\b|<ul\b|<ol\b/i);
  });

  it("shows unsafe html as text instead of elements", () => {
    const markup = html('<script>alert("x")</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">click</a>');

    assert.doesNotMatch(markup, /<\s*script/i);
    assert.doesNotMatch(markup, /<\s*img/i);
    assert.doesNotMatch(markup, /<\s*a\b/i);
    assert.match(markup, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
    assert.match(markup, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.match(markup, /&lt;a href=&quot;javascript:alert\(1\)&quot;&gt;click&lt;\/a&gt;/);
  });

  it("renders emphasis, lists, code, paragraphs, and line breaks", () => {
    const markup = html(["**Bold** and *italic* with `code`.", "Next line.", "", "- one", "- two", "", "1. first", "2. second"].join("\n"));

    assert.match(markup, /<strong[^>]*>Bold<\/strong>/);
    assert.match(markup, /<em>italic<\/em>/);
    assert.match(markup, /<code[^>]*>code<\/code>/);
    assert.match(markup, /Next line/);
    assert.match(markup, /<br\/>/);
    assert.match(markup, /<ul[^>]*>/);
    assert.match(markup, /<li[^>]*>one<\/li>/);
    assert.match(markup, /<ol[^>]*>/);
    assert.match(markup, /<li[^>]*>second<\/li>/);
    assert.equal((markup.match(/<p\b/g) ?? []).length, 1);
    assert.match(html("First paragraph.\n\nSecond paragraph."), /<p[^>]*>First paragraph\.<\/p><p[^>]*>Second paragraph\.<\/p>/);
  });
});
