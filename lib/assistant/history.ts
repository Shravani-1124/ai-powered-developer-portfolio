export const MAX_CONVERSATION_MESSAGES = 8;
export const MAX_CONVERSATION_MESSAGE_LENGTH = 2000;

export type ConversationTurn = {
  role: "user" | "assistant";
  content: string;
};

type HistoryEntry = {
  kind: string;
  text: string;
  streaming?: boolean;
};

/** Recent user and assistant turns. Welcome text, notices, and a new chat are empty. */
export function conversationHistory(entries: readonly HistoryEntry[]): ConversationTurn[] {
  const turns: ConversationTurn[] = [];

  for (const entry of entries) {
    if (entry.kind !== "user" && entry.kind !== "assistant") {
      continue;
    }
    if (entry.streaming) {
      continue;
    }

    const content = entry.text.trim().slice(0, MAX_CONVERSATION_MESSAGE_LENGTH);
    if (!content) {
      continue;
    }

    turns.push({ role: entry.kind, content });
  }

  return turns.slice(-MAX_CONVERSATION_MESSAGES);
}
