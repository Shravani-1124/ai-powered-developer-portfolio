import { Fragment, type ReactNode } from "react";
import { parseAssistantMarkdown, type InlineNode } from "@/lib/assistant/markdown";

const linkClass =
  "text-accent-soft underline decoration-accent/70 decoration-1 underline-offset-[3px] wrap-anywhere hover:text-ink";

export function AssistantMarkdown({ text }: { text: string }) {
  const blocks = parseAssistantMarkdown(text);
  if (blocks.length === 0) {
    return null;
  }

  return (
    <div className="min-w-0 space-y-3 wrap-anywhere">
      {blocks.map((block, index) => {
        if (block.type === "list") {
          const ListTag = block.ordered ? "ol" : "ul";
          return (
            <ListTag
              key={index}
              className={
                block.ordered
                  ? "m-0 list-decimal space-y-1 pl-5"
                  : "m-0 list-disc space-y-1 pl-5"
              }
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="min-w-0 pl-1 wrap-anywhere">
                  {renderInline(item)}
                </li>
              ))}
            </ListTag>
          );
        }

        return (
          <p key={index} className="m-0 min-w-0 wrap-anywhere">
            {renderInline(block.children)}
          </p>
        );
      })}
    </div>
  );
}

function renderInline(nodes: readonly InlineNode[]): ReactNode[] {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text":
        return <Fragment key={index}>{node.text}</Fragment>;
      case "break":
        return <br key={index} />;
      case "code":
        return (
          <code key={index} className="rounded-sm bg-paper px-1 font-mono text-[0.92em] text-accent-soft">
            {node.text}
          </code>
        );
      case "strong":
        return (
          <strong key={index} className="font-semibold">
            {renderInline(node.children)}
          </strong>
        );
      case "emphasis":
        return <em key={index}>{renderInline(node.children)}</em>;
      case "link":
        return (
          <a key={index} href={node.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {renderInline(node.children)}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        );
    }
  });
}
