import type { ConversationTurn } from "./history";

export const WELCOME_TEXT =
  "Ask about the work, the studies, or the tools. Answers use the portfolio notes this assistant has, and it says when those notes are not enough.";

export const PLACEHOLDER_LABEL = "AI responses are not enabled yet.";

export const UNAVAILABLE_TEXT = "The assistant service is unavailable. The question is still in this chat.";

const conversationIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type ChatApiResponse = {
  status: "answered" | "unavailable" | "placeholder";
  reply: string | null;
  received_message: string;
  conversation_id: string | null;
  notice: string;
};

export function assistantApiUrl(): string {
  const configured = process.env.NEXT_PUBLIC_ASSISTANT_API_URL?.trim();
  return (configured || "http://127.0.0.1:8000").replace(/\/$/, "");
}

export function createConversationId(): string {
  const id = crypto.randomUUID();

  if (!conversationIdPattern.test(id) || id.length > 80) {
    throw new Error("Could not start a conversation.");
  }

  return id;
}

/** Reads the chat JSON. A placeholder is never treated as a model answer. */
export function parseChatResponse(value: unknown): ChatApiResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const row = value as Record<string, unknown>;
  const conversationId = row.conversation_id;
  const notice = typeof row.notice === "string" ? row.notice.trim() : "";

  if (typeof row.received_message !== "string") {
    return null;
  }

  if (conversationId !== null && typeof conversationId !== "string") {
    return null;
  }

  if (row.status === "answered") {
    if (typeof row.reply !== "string" || !row.reply.trim()) {
      return null;
    }
    return {
      status: "answered",
      reply: row.reply.trim(),
      received_message: row.received_message,
      conversation_id: conversationId,
      notice,
    };
  }

  if ((row.status === "placeholder" || row.status === "unavailable") && row.reply === null && notice) {
    return {
      status: row.status,
      reply: null,
      received_message: row.received_message,
      conversation_id: conversationId,
      notice,
    };
  }

  return null;
}

export async function postChatMessage(
  input: { message: string; conversationId: string; history?: readonly ConversationTurn[] },
  fetchImpl: typeof fetch = fetch,
): Promise<ChatApiResponse> {
  let response: Response;
  const body: { message: string; conversation_id: string; history?: readonly ConversationTurn[] } = {
    message: input.message,
    conversation_id: input.conversationId,
  };

  if (input.history && input.history.length > 0) {
    body.history = input.history;
  }

  try {
    response = await fetchImpl(`${assistantApiUrl()}/api/chat`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(UNAVAILABLE_TEXT);
  }

  if (!response.ok) {
    throw new Error(UNAVAILABLE_TEXT);
  }

  try {
    const parsed = parseChatResponse(await response.json());
    if (!parsed) {
      throw new Error(UNAVAILABLE_TEXT);
    }
    return parsed;
  } catch (error) {
    if (error instanceof Error && error.message === UNAVAILABLE_TEXT) {
      throw error;
    }
    throw new Error(UNAVAILABLE_TEXT);
  }
}
