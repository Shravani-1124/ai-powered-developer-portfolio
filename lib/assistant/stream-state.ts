export type StreamEntry = {
  id: string;
  kind: string;
  text: string;
  streaming?: boolean;
};

/** Adds the first piece of a reply, then appends later pieces onto that same entry. */
export function appendChunk<T extends StreamEntry>(entries: readonly T[], id: string, chunk: string): T[] {
  if (!entries.some((entry) => entry.id === id)) {
    return [...entries, { id, kind: "assistant", text: chunk, streaming: true } as T];
  }
  return entries.map((entry) => (entry.id === id ? { ...entry, text: entry.text + chunk, streaming: true } : entry));
}

/** Replaces the growing text with the server's finished reply. */
export function completeReply<T extends StreamEntry>(entries: readonly T[], id: string, reply: string): T[] {
  const finished = { id, kind: "assistant", text: reply, streaming: false } as T;
  if (!entries.some((entry) => entry.id === id)) {
    return [...entries, finished];
  }
  return entries.map((entry) => (entry.id === id ? { ...entry, text: reply, kind: "assistant", streaming: false } : entry));
}

export function dropReply<T extends { id: string }>(entries: readonly T[], id: string): T[] {
  return entries.filter((entry) => entry.id !== id);
}

/** Keeps the text already shown when the visitor stops generation. */
export function stopReply<T extends StreamEntry>(entries: readonly T[], id: string): T[] {
  return entries.map((entry) => (entry.id === id ? { ...entry, streaming: false } : entry));
}
