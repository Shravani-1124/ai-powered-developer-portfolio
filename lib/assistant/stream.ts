import { UNAVAILABLE_TEXT, assistantApiUrl, parseChatResponse, type ChatApiResponse } from "./api";
import type { ConversationTurn } from "./history";

export const INTERRUPTED_TEXT = "The reply was interrupted. Please send the question again.";

export type SseEvent = {
  event: string;
  data: string;
};

export function isAbortError(error: unknown): boolean {
  return (
    (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

/** Pulls complete SSE blocks out of a text buffer. The remainder stays for the next read. */
export function takeSseEvents(buffer: string): { events: SseEvent[]; rest: string } {
  const normalized = buffer.replace(/\r\n/g, "\n");
  const blocks = normalized.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: SseEvent[] = [];

  for (const block of blocks) {
    if (!block.trim()) {
      continue;
    }
    let event = "message";
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) {
        event = line.slice("event:".length).trim();
      } else if (line.startsWith("data:")) {
        data.push(line.slice("data:".length).trim());
      }
    }
    if (data.length > 0) {
      events.push({ event, data: data.join("\n") });
    }
  }

  return { events, rest };
}

export async function streamChatMessage(
  input: { message: string; conversationId: string; history?: readonly ConversationTurn[] },
  onChunk: (text: string) => void,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<ChatApiResponse> {
  const body: { message: string; conversation_id: string; history?: readonly ConversationTurn[] } = {
    message: input.message,
    conversation_id: input.conversationId,
  };
  if (input.history && input.history.length > 0) {
    body.history = input.history;
  }

  let response: Response;
  try {
    response = await fetchImpl(`${assistantApiUrl()}/api/chat/stream`, {
      method: "POST",
      headers: { Accept: "text/event-stream", "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    throw new Error(UNAVAILABLE_TEXT);
  }

  if (!response.ok || !response.body) {
    throw new Error(UNAVAILABLE_TEXT);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawDone = false;

  try {
    while (!sawDone) {
      const read = await reader.read();
      if (signal?.aborted) {
        throw abortError();
      }
      if (read.done) {
        break;
      }
      buffer += decoder.decode(read.value, { stream: true });
      const parsed = takeSseEvents(buffer);
      buffer = parsed.rest;
      for (const event of parsed.events) {
        if (event.event === "chunk") {
          const text = chunkText(event.data);
          if (text) {
            onChunk(text);
          }
          continue;
        }
        if (event.event === "done") {
          const reply = parseChatResponse(parseJson(event.data));
          if (!reply || reply.status !== "answered" || !reply.reply) {
            throw new Error(UNAVAILABLE_TEXT);
          }
          sawDone = true;
          return reply;
        }
        if (event.event === "error") {
          const failure = parseChatResponse(parseJson(event.data));
          throw new Error(failure?.notice || UNAVAILABLE_TEXT);
        }
      }
    }
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    if (error instanceof Error && visitorNotice(error.message)) {
      throw error;
    }
    throw new Error(UNAVAILABLE_TEXT);
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  throw new Error(INTERRUPTED_TEXT);
}

function chunkText(data: string): string {
  const payload = parseJson(data);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "";
  }
  const text = (payload as { text?: unknown }).text;
  return typeof text === "string" ? text : "";
}

function parseJson(data: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    throw new Error("Failed to parse stream");
  }
}

function visitorNotice(message: string): boolean {
  return (
    message === UNAVAILABLE_TEXT ||
    message === INTERRUPTED_TEXT ||
    message === "The assistant could not answer just now. Please try again in a moment."
  );
}

function abortError(): Error {
  const error = new Error("The reply was stopped.");
  error.name = "AbortError";
  return error;
}
