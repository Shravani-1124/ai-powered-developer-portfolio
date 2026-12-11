import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { assistantApiUrl, parseChatResponse, postChatMessage, createConversationId } from "../lib/assistant/api";
import { conversationHistory, MAX_CONVERSATION_MESSAGE_LENGTH, MAX_CONVERSATION_MESSAGES } from "../lib/assistant/history";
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
  it("stays on the homepage and leaves other routes alone", () => {
    assert.equal(showsPortfolioChat("/"), true);
    assert.equal(showsPortfolioChat("/projects"), false);
    assert.equal(showsPortfolioChat("/projects/stocklens"), false);
    assert.equal(showsPortfolioChat("/about"), false);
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

  it("sends recent turns and leaves a new conversation empty", async () => {
    const calls: Array<{ body: string }> = [];
    const fetchImpl: typeof fetch = async (_url, init) => {
      calls.push({ body: String(init?.body) });
      return new Response(JSON.stringify(answered), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    const history = [
      { role: "user" as const, content: "Tell me about StockLens." },
      { role: "assistant" as const, content: "StockLens is a stock analysis platform." },
    ];

    await postChatMessage({ message: "What was its backend built with?", conversationId: "visit-1", history }, fetchImpl);

    assert.deepEqual(JSON.parse(calls[0]?.body ?? ""), {
      message: "What was its backend built with?",
      conversation_id: "visit-1",
      history,
    });
    assert.deepEqual(conversationHistory([{ kind: "welcome", text: "Ask about the work." }]), []);
    assert.deepEqual(
      conversationHistory([
        { kind: "welcome", text: "Welcome" },
        { kind: "user", text: "Tell me about StockLens." },
        { kind: "notice", text: "Not an answer" },
        { kind: "assistant", text: "StockLens is a stock analysis platform." },
      ]),
      history,
    );
  });

  it("keeps only the recent bounded turns", () => {
    const entries = Array.from({ length: 12 }, (_, index) => ({
      kind: index % 2 === 0 ? "user" : "assistant",
      text: `Turn ${index} ${"x".repeat(MAX_CONVERSATION_MESSAGE_LENGTH + 50)}`,
    }));
    const history = conversationHistory(entries);

    assert.equal(history.length, MAX_CONVERSATION_MESSAGES);
    assert.equal(history[0]?.content.startsWith("Turn 4 "), true);
    assert.equal(history[0]?.content.length, MAX_CONVERSATION_MESSAGE_LENGTH);
    assert.equal(history.at(-1)?.role, "assistant");
  });

  it("creates a conversation id the backend can store", () => {
    const id = createConversationId();
    assert.match(id, /^[0-9a-f-]{36}$/);
    assert.ok(id.length <= 80);
  });
});

describe("portfolio assistant API address", () => {
  it("keeps a configured production address and uses localhost only when unset", () => {
    const previous = process.env.NEXT_PUBLIC_ASSISTANT_API_URL;
    try {
      process.env.NEXT_PUBLIC_ASSISTANT_API_URL = "https://assistant.example.com/";
      assert.equal(assistantApiUrl(), "https://assistant.example.com");

      process.env.NEXT_PUBLIC_ASSISTANT_API_URL = "https://assistant.example.com";
      assert.equal(assistantApiUrl(), "https://assistant.example.com");
      assert.equal(assistantApiUrl().includes("127.0.0.1"), false);

      delete process.env.NEXT_PUBLIC_ASSISTANT_API_URL;
      assert.equal(assistantApiUrl(), "http://127.0.0.1:8000");
    } finally {
      if (previous === undefined) {
        delete process.env.NEXT_PUBLIC_ASSISTANT_API_URL;
      } else {
        process.env.NEXT_PUBLIC_ASSISTANT_API_URL = previous;
      }
    }
  });
});

describe("portfolio chat boundary", () => {
  it("does not put API keys in the chat client", () => {
    const api = readFileSync(new URL("../lib/assistant/api.ts", import.meta.url), "utf8");
    const stream = readFileSync(new URL("../lib/assistant/stream.ts", import.meta.url), "utf8");
    const streamState = readFileSync(new URL("../lib/assistant/stream-state.ts", import.meta.url), "utf8");
    const assistant = readFileSync(new URL("../components/home/portfolio-assistant.tsx", import.meta.url), "utf8");
    const history = readFileSync(new URL("../lib/assistant/history.ts", import.meta.url), "utf8");
    const transcript = readFileSync(new URL("../components/assistant/chat-transcript.tsx", import.meta.url), "utf8");
    const markdown = readFileSync(new URL("../lib/assistant/markdown.ts", import.meta.url), "utf8");
    const renderer = readFileSync(new URL("../components/assistant/assistant-markdown.tsx", import.meta.url), "utf8");
    const frame = readFileSync(new URL("../components/layout/SiteFrame.tsx", import.meta.url), "utf8");
    const source = api + stream + streamState + assistant + history + transcript + markdown + renderer;
    const userBranch = transcript.slice(transcript.indexOf('kind === "user"'), transcript.indexOf('kind === "assistant"'));

    assert.match(api, /NEXT_PUBLIC_ASSISTANT_API_URL/);
    assert.match(transcript, /kind: "assistant"/);
    assert.match(transcript, /kind: "notice"/);
    assert.match(transcript, /AssistantMarkdown/);
    assert.match(assistant, /exampleQuestions/);
    assert.match(assistant, /conversationHistory\(entries\)/);
    assert.ok(assistant.indexOf("conversationHistory(entries)") < assistant.indexOf('kind: "user"'));
    assert.match(history, /kind !== "user" && entry.kind !== "assistant"/);
    assert.match(userBranch, /\{entry\.text\}/);
    assert.doesNotMatch(userBranch, /AssistantMarkdown/);
    assert.doesNotMatch(frame, /PortfolioChat|PortfolioAssistant/);
    assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
    assert.doesNotMatch(source, /GEMINI_API_KEY|OPENAI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_PUBLISHABLE_KEY/);
  });
});
