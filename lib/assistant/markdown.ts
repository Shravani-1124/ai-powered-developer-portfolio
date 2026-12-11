export type InlineNode =
  | { type: "text"; text: string }
  | { type: "strong"; children: InlineNode[] }
  | { type: "emphasis"; children: InlineNode[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: InlineNode[] }
  | { type: "break" };

export type BlockNode =
  | { type: "paragraph"; children: InlineNode[] }
  | { type: "list"; ordered: boolean; items: InlineNode[][] };

const BULLET = /^[-*+]\s+(.+)$/;
const NUMBERED = /^\d+\.\s+(.+)$/;

/** http(s) addresses only. Other schemes stay text so the model cannot supply a script URL. */
export function safeAssistantHref(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || hasUnsafeUrlCharacters(trimmed)) {
    return null;
  }

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    if (url.username || url.password) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

export function parseAssistantMarkdown(source: string): BlockNode[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: BlockNode[] = [];
  let paragraph: string[] = [];

  function flushParagraph() {
    if (paragraph.length === 0) {
      return;
    }
    const children: InlineNode[] = [];
    paragraph.forEach((line, index) => {
      if (index > 0) {
        children.push({ type: "break" });
      }
      children.push(...parseInline(line));
    });
    blocks.push({ type: "paragraph", children });
    paragraph = [];
  }

  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    const bullet = BULLET.exec(line);
    const numbered = NUMBERED.exec(line);
    if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered);
      const items: InlineNode[][] = [];
      while (index < lines.length) {
        const current = lines[index] ?? "";
        const match = (ordered ? NUMBERED : BULLET).exec(current);
        if (!match) {
          break;
        }
        items.push(parseInline(match[1] ?? ""));
        index += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    if (line.trim() === "") {
      flushParagraph();
      index += 1;
      continue;
    }

    paragraph.push(line);
    index += 1;
  }

  flushParagraph();
  return blocks;
}

function parseInline(input: string, allowLinks = true): InlineNode[] {
  const nodes: InlineNode[] = [];
  let buffer = "";
  let index = 0;

  function flush() {
    if (buffer.length === 0) {
      return;
    }
    nodes.push({ type: "text", text: buffer });
    buffer = "";
  }

  while (index < input.length) {
    const code = matchCode(input, index);
    if (code) {
      flush();
      nodes.push({ type: "code", text: code.text });
      index = code.end;
      continue;
    }

    if (allowLinks) {
      const link = matchLink(input, index);
      if (link) {
        flush();
        const href = safeAssistantHref(link.href);
        if (href) {
          nodes.push({ type: "link", href, children: parseInline(link.label, false) });
        } else {
          nodes.push({ type: "text", text: input.slice(index, link.end) });
        }
        index = link.end;
        continue;
      }

      const autolink = matchAutolink(input, index);
      if (autolink) {
        flush();
        nodes.push({
          type: "link",
          href: autolink.href,
          children: [{ type: "text", text: autolink.display }],
        });
        index = autolink.end;
        continue;
      }
    }

    const strong = matchWrap(input, index, "**") ?? matchWrap(input, index, "__");
    if (strong) {
      flush();
      nodes.push({ type: "strong", children: parseInline(strong.inner, allowLinks) });
      index = strong.end;
      continue;
    }

    const emphasis = matchEmphasis(input, index);
    if (emphasis) {
      flush();
      nodes.push({ type: "emphasis", children: parseInline(emphasis.inner, allowLinks) });
      index = emphasis.end;
      continue;
    }

    buffer += input[index];
    index += 1;
  }

  flush();
  return nodes;
}

function matchCode(input: string, index: number): { text: string; end: number } | null {
  if (input[index] !== "`") {
    return null;
  }
  const end = input.indexOf("`", index + 1);
  if (end <= index + 1) {
    return null;
  }
  return { text: input.slice(index + 1, end), end: end + 1 };
}

function matchLink(input: string, index: number): { label: string; href: string; end: number } | null {
  if (input[index] !== "[") {
    return null;
  }
  const labelEnd = input.indexOf("]", index + 1);
  if (labelEnd <= index + 1 || input[labelEnd + 1] !== "(") {
    return null;
  }
  const hrefEnd = input.indexOf(")", labelEnd + 2);
  if (hrefEnd === -1) {
    return null;
  }
  const label = input.slice(index + 1, labelEnd);
  const href = input.slice(labelEnd + 2, hrefEnd).trim();
  if (!label || !href) {
    return null;
  }
  return { label, href, end: hrefEnd + 1 };
}

function matchAutolink(input: string, index: number): { href: string; display: string; end: number } | null {
  const rest = input.slice(index);
  const match = /^(https?:\/\/[^\s<>\]]+)/i.exec(rest);
  if (!match) {
    return null;
  }
  const display = (match[1] ?? "").replace(/[.,;:!?)]+$/g, "");
  const href = safeAssistantHref(display);
  if (!href || display.length === 0) {
    return null;
  }
  return { href, display, end: index + display.length };
}

function matchWrap(input: string, index: number, marker: string): { inner: string; end: number } | null {
  if (!input.startsWith(marker, index)) {
    return null;
  }
  const start = index + marker.length;
  const close = input.indexOf(marker, start);
  if (close <= start) {
    return null;
  }
  return { inner: input.slice(start, close), end: close + marker.length };
}

function matchEmphasis(input: string, index: number): { inner: string; end: number } | null {
  const marker = input[index];
  if ((marker !== "*" && marker !== "_") || input[index + 1] === marker) {
    return null;
  }
  if (marker === "_" && index > 0 && isWord(input[index - 1] ?? "")) {
    return null;
  }

  const start = index + 1;
  for (let cursor = start; cursor < input.length; cursor += 1) {
    if (input[cursor] !== marker || input[cursor + 1] === marker) {
      if (input[cursor] === marker) {
        cursor += 1;
      }
      continue;
    }
    if (cursor === start) {
      return null;
    }
    if (marker === "_" && (isWord(input[cursor - 1] ?? "") || isWord(input[cursor + 1] ?? ""))) {
      continue;
    }
    return { inner: input.slice(start, cursor), end: cursor + 1 };
  }

  return null;
}

function isWord(character: string): boolean {
  return /[0-9A-Za-z_]/.test(character);
}

function hasUnsafeUrlCharacters(value: string): boolean {
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code <= 32 || character === "<" || character === ">") {
      return true;
    }
  }
  return false;
}
