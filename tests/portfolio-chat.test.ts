import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { parseChatResponse, postChatMessage, createConversationId } from "../lib/assistant/api";
import { showsPortfolioChat } from "../lib/assistant/visibility";

const placeholder = {
  status: "placeholder",
  reply: null,
  received_message: "What did you study?",
  conversation_id: "visit-1",
  notice: "No language model is connected. This response only confirms that the question was received.",
};

const answered = {
  status: "answered",
  reply: "The portfolio lists a B.Tech. in Engineering Physics at IIT Bombay.",
  received_message: "What did you study?",
  conversation_id: "visit-1",
  notice: "",
};

describe("portfolio chat visibility", () => {
  it("stays on public pages and leaves admin and sign-in pages alone", () => {
    assert.equal(showsPortfolioChat("/"), true);
    assert.equal(showsPortfolioChat("/projects"), true);
    assert.equal(showsPortfolioChat("/projects/stocklens"), true);
    assert.equal(showsPortfolioChat("/admin"), false);
    assert.equal(showsPortfolioChat("/admin/login"), false);
    assert.equal(showsPortfolioChat("/admin/projects"), false);
    assert.equal(showsPortfolioChat("/auth/update-password"), false);
  });
});

describe("portfolio chat response", () => {
  it("accepts a model reply and still refuses to treat a placeholder as an answer", () => {
    assert.equal(parseChatResponse(answered)?.reply, answered.reply);
    assert.equal(parseChatResponse(answered)?.status, "answered");
    assert.deepEqual(parseChatResponse(placeholder)?.notice, placeholder.notice);
    assert.equal(parseChatResponse({ ...placeholder, reply: "I studied physics." }), null);
    assert.equal(parseChatResponse({ ...answered, reply: "   " }), null);
    assert.equal(
      parseChatResponse({
        ...answered,
        status: "unavailable",
        reply: null,
        notice: "The assistant could not answer just now.",
      })?.notice,
      "The assistant could not answer just now.",
    );
    assert.equal(parseChatResponse(null), null);
  });

  it("posts the question and conversation id, and reports an unavailable service", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchImpl: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify(answered), { status: 200, headers: { "Content-Type": "application/json" } });
    };

    const response = await postChatMessage({ message: "What did you study?", conversationId: "visit-1" }, fetchImpl);

    assert.equal(response.reply, answered.reply);
    assert.equal(response.status, "answered");
    assert.equal(calls.length, 1);
    assert.match(calls[0]?.url ?? "", /\/api\/chat$/);
    assert.equal(calls[0]?.init?.method, "POST");
    assert.deepEqual(JSON.parse(String(calls[0]?.init?.body)), { message: "What did you study?", conversation_id: "visit-1" });

    const failed: typeof fetch = async () => {
      throw new Error("connect ECONNREFUSED");
    };
    await assert.rejects(postChatMessage({ message: "Hello", conversationId: "visit-1" }, failed), /unavailable/);
  });

  it("creates a conversation id the backend can store", () => {
    const id = createConversationId();
    assert.match(id, /^[0-9a-f-]{36}$/);
    assert.ok(id.length <= 80);
  });
});

describe("portfolio chat boundary", () => {
  it("does not put API keys in the chat client", () => {
    const api = readFileSync(new URL("../lib/assistant/api.ts", import.meta.url), "utf8");
    const widget = readFileSync(new URL("../components/assistant/portfolio-chat.tsx", import.meta.url), "utf8");
    const source = api + widget;

    assert.match(api, /NEXT_PUBLIC_ASSISTANT_API_URL/);
    assert.match(widget, /kind: "assistant"/);
    assert.match(widget, /kind: "notice"/);
    assert.doesNotMatch(source, /OPENAI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_PUBLISHABLE_KEY/);
  });
});
