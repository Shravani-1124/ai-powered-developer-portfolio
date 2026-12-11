import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { conversationHistory } from "../lib/assistant/history";
import { INTERRUPTED_TEXT, isAbortError, streamChatMessage, takeSseEvents } from "../lib/assistant/stream";
import { appendChunk, completeReply, dropReply, stopReply } from "../lib/assistant/stream-state";

const done = {
  status: "answered",
  reply: "Hello there",
  received_message: "What is StockLens?",
  conversation_id: "visit-1",
  notice: "",
};

function streamResponse(parts: string[], status = 200): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const part of parts) {
          controller.enqueue(encoder.encode(part));
        }
        controller.close();
      },
    }),
    { status, headers: { "Content-Type": "text/event-stream" } },
  );
}

describe("portfolio stream", () => {
  it("assembles chunks and keeps the finished reply", async () => {
    const chunks: string[] = [];
    const calls: Array<{ url: string; body: string }> = [];
    const fetchImpl: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), body: String(init?.body) });
      return streamResponse([
        `event: chunk\ndata: ${JSON.stringify({ text: "Hel" })}\n\n`,
        `event: chunk\ndata: ${JSON.stringify({ text: "lo" })}\n\n`,
        `event: done\ndata: ${JSON.stringify(done)}\n\n`,
      ]);
    };

    const response = await streamChatMessage(
      {
        message: "What is StockLens?",
        conversationId: "visit-1",
        history: [{ role: "user", content: "Tell me about StockLens." }],
      },
      (text) => chunks.push(text),
      fetchImpl,
    );

    assert.deepEqual(chunks, ["Hel", "lo"]);
    assert.equal(response.reply, "Hello there");
    assert.match(calls[0]?.url ?? "", /\/api\/chat\/stream$/);
    assert.equal(JSON.parse(calls[0]?.body ?? "").history[0].content, "Tell me about StockLens.");

    const growing = appendChunk(appendChunk([], "reply-1", "Hel"), "reply-1", "lo");
    assert.equal(conversationHistory(growing).length, 0);
    const finished = completeReply(growing, "reply-1", response.reply ?? "");
    assert.deepEqual(conversationHistory(finished), [{ role: "assistant", content: "Hello there" }]);
    assert.equal(finished.length, 1);
  });

  it("reads an event that arrives in pieces", () => {
    const first = takeSseEvents('event: chunk\ndata: {"text":"Hel');
    assert.deepEqual(first.events, []);
    const second = takeSseEvents(`${first.rest}lo"}\n\nevent: done\ndata: ${JSON.stringify(done)}\n\n`);
    assert.equal(second.events[0]?.event, "chunk");
    assert.equal(JSON.parse(second.events[0]?.data ?? "").text, "Hello");
    assert.equal(second.events[1]?.event, "done");
  });

  it("reports an interrupted stream and drops the partial reply", async () => {
    const fetchImpl: typeof fetch = async () =>
      streamResponse([`event: chunk\ndata: ${JSON.stringify({ text: "Partial" })}\n\n`]);
    await assert.rejects(
      streamChatMessage({ message: "Hello", conversationId: "visit-1" }, () => undefined, fetchImpl),
      new RegExp(INTERRUPTED_TEXT.replace(/[.]/g, "\\.")),
    );
    assert.deepEqual(dropReply([{ id: "reply-1", kind: "assistant", text: "Partial", streaming: true }], "reply-1"), []);
  });

  it("surfaces a stream error without keeping the partial text", async () => {
    const notice = "The assistant could not answer just now. Please try again in a moment.";
    const fetchImpl: typeof fetch = async () =>
      streamResponse([
        `event: chunk\ndata: ${JSON.stringify({ text: "Partial" })}\n\n`,
        `event: error\ndata: ${JSON.stringify({
          status: "unavailable",
          reply: null,
          received_message: "Hello",
          conversation_id: "visit-1",
          notice,
        })}\n\n`,
      ]);
    await assert.rejects(
      streamChatMessage({ message: "Hello", conversationId: "visit-1" }, () => undefined, fetchImpl),
      new RegExp(notice.replace(/[.]/g, "\\.")),
    );
  });

  it("lets the visitor stop generation and keep one partial reply", async () => {
    const controller = new AbortController();
    const fetchImpl: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    const pending = streamChatMessage(
      { message: "Hello", conversationId: "visit-1" },
      () => undefined,
      fetchImpl,
      controller.signal,
    );
    controller.abort();
    await assert.rejects(pending, (error: unknown) => isAbortError(error));

    const stopped = stopReply([{ id: "reply-1", kind: "assistant", text: "Hello", streaming: true }], "reply-1");
    assert.equal(stopped[0]?.streaming, false);
    assert.deepEqual(conversationHistory(stopped), [{ role: "assistant", content: "Hello" }]);
  });

  it("shows a generating state, a stop control, and markdown after the reply is finished", () => {
    const assistant = readFileSync(new URL("../components/home/portfolio-assistant.tsx", import.meta.url), "utf8");
    const transcript = readFileSync(new URL("../components/assistant/chat-transcript.tsx", import.meta.url), "utf8");
    assert.match(assistant, /streamChatMessage/);
    assert.match(assistant, /Writing a reply\./);
    assert.match(assistant, />\s*Stop\s*</);
    assert.match(assistant, /completeReply/);
    assert.match(assistant, /if \(!question \|\| pending\)/);
    assert.match(assistant, /disabled=\{pending\}/);
    assert.match(transcript, /entry\.streaming/);
    assert.match(transcript, /AssistantMarkdown/);
    assert.ok(transcript.indexOf("entry.streaming") < transcript.indexOf("<AssistantMarkdown"));
  });
});
